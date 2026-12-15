"""
Suspicious Activity Detection Engine (Milestone 3 – Task VI).

Monitors PostgreSQL `audit_logs` within configurable rolling windows (plus optional Redis counters)
for anomalous security patterns, classifies severities (LOW | MEDIUM | HIGH | CRITICAL),
prevents duplicate alerts inside the same detection window, and integrates with Notifications.
"""

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import distinct, func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.mongodb import log_mongo_event
from app.models.audit import AuditLog
from app.models.security_event import SecurityEvent
from app.models.user import User
from app.schemas.notification_schema import (
    PaginatedSecurityEventResponse,
    SecurityEventItem,
    SecuritySeverityCounts,
)
from app.services.audit_service import sanitize_text
from app.services.notification_service import create_notification, notify_admins

logger = logging.getLogger("trustshare.detection")


def _upsert_security_event(
    db: Session,
    *,
    event_type: str,
    severity: str,
    dedup_key: str,
    description: str,
    detection_reason: str,
    user_id: Optional[str] = None,
    username: Optional[str] = None,
    ip_address: Optional[str] = None,
    resource: Optional[str] = None,
    window_seconds: Optional[int] = None,
) -> Optional[SecurityEvent]:
    """
    Creates a SecurityEvent or increments an existing active window event with matching dedup_key.
    Prevents duplicate alert generation and notification storms inside the same detection window.
    """
    win = window_seconds or settings.SUSPICIOUS_WINDOW_SECONDS
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(seconds=win)

    existing = (
        db.query(SecurityEvent)
        .filter(
            SecurityEvent.dedup_key == dedup_key,
            SecurityEvent.last_seen_at >= cutoff,
        )
        .order_by(SecurityEvent.detected_at.desc())
        .first()
    )

    if existing is not None:
        existing.occurrence_count = (existing.occurrence_count or 1) + 1
        existing.last_seen_at = now
        existing.severity = _max_severity(existing.severity, severity)
        existing.detection_reason = sanitize_text(detection_reason, max_len=500) or existing.detection_reason
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return existing

    event = SecurityEvent(
        event_type=event_type.strip().upper()[:64],
        severity=severity.strip().upper()[:20],
        user_id=user_id,
        username=sanitize_text(username, max_len=255),
        ip_address=ip_address[:45] if ip_address else None,
        resource=sanitize_text(resource, max_len=255),
        description=sanitize_text(description, max_len=500) or event_type,
        detection_reason=sanitize_text(detection_reason, max_len=500) or "Threshold exceeded",
        dedup_key=dedup_key[:255],
        occurrence_count=1,
        status="OPEN",
        notification_dispatched=True,
        detected_at=now,
        last_seen_at=now,
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    # Dispatch notification once per detection window
    if user_id:
        user_notif_type = "SUSPICIOUS_LOGIN" if "LOGIN" in event.event_type or "ACCOUNT" in event.event_type else "SECURITY_WARNING"
        create_notification(
            db,
            recipient_user_id=user_id,
            notification_type=user_notif_type,
            severity=event.severity,
            title=f"Security Alert: {event.event_type.replace('_', ' ').title()}",
            description=event.description,
            resource=event.resource,
            is_admin_alert=False,
        )
        if event.severity in ("MEDIUM", "HIGH", "CRITICAL"):
            from app.models.user import User
            from app.services.email_service import send_security_alert_email

            target_u = db.query(User).filter(User.id == user_id).first()
            if target_u and target_u.is_active:
                send_security_alert_email(
                    db,
                    user=target_u,
                    event_title=f"Security Alert: {event.event_type.replace('_', ' ').title()}",
                    description=f"{event.description} ({event.detection_reason})",
                    severity=event.severity,
                    resource=event.resource,
                    bypass_opt_out=((event.severity or "").upper() == "CRITICAL"),
                )

    notify_admins(
        db,
        notification_type="ADMIN_ALERT" if event.severity in ("HIGH", "CRITICAL") else "SECURITY_WARNING",
        severity=event.severity,
        title=f"[{event.severity}] {event.event_type.replace('_', ' ').title()}",
        description=f"{event.description} — {event.detection_reason}",
        resource=event.resource or event.username or event.ip_address,
        isolated=True,
    )

    log_mongo_event(
        "security_audit_events",
        {
            "action": "SUSPICIOUS_ACTIVITY_DETECTED",
            "security_event_id": event.id,
            "event_type": event.event_type,
            "severity": event.severity,
            "user_id": event.user_id,
            "username": event.username,
            "ip_address": event.ip_address,
            "reason": event.detection_reason,
        },
    )
    return event


def _max_severity(a: str, b: str) -> str:
    order = {"LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}
    return a if order.get(a.upper(), 0) >= order.get(b.upper(), 0) else b


def evaluate_event_trigger(
    *,
    action: str,
    user_id: Optional[str] = None,
    username: Optional[str] = None,
    ip_address: Optional[str] = None,
    resource: Optional[str] = None,
) -> List[SecurityEvent]:
    """
    Runs lightweight, threshold-driven suspicious activity rules after security-relevant events
    using an isolated DB session so primary endpoints remain resilient.
    """
    act = (action or "").strip().upper()
    if act not in (
        "LOGIN_FAILED",
        "LOGIN_SUCCESS",
        "UNAUTHORIZED_ACCESS",
        "FILE_DOWNLOADED",
        "PERMISSION_UPDATED",
        "FILE_SHARED",
        "SHARE_REVOKED",
    ):
        return []

    detected: List[SecurityEvent] = []
    window = settings.SUSPICIOUS_WINDOW_SECONDS
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=window)

    try:
        with SessionLocal() as db:
            # Resolve target user_id if only username email was supplied (e.g. failed login)
            resolved_uid = user_id
            if not resolved_uid and username:
                row = db.query(User.id).filter(User.email == username.lower().strip()).first()
                if row:
                    resolved_uid = row[0]

            if act == "LOGIN_FAILED":
                if username:
                    acct_fails = (
                        db.query(func.count(AuditLog.id))
                        .filter(
                            AuditLog.action == "LOGIN_FAILED",
                            AuditLog.username == username.lower().strip(),
                            AuditLog.created_at >= cutoff,
                        )
                        .scalar()
                        or 0
                    )
                    if acct_fails >= settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD:
                        sev = "CRITICAL" if acct_fails >= (settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD * 2) else "HIGH"
                        ev = _upsert_security_event(
                            db,
                            event_type="MULTIPLE_FAILED_LOGINS",
                            severity=sev,
                            dedup_key=f"MULTIPLE_FAILED_LOGINS:{username.lower().strip()}",
                            description=f"Multiple failed login attempts detected for '{username.lower().strip()}'",
                            detection_reason=f"{acct_fails} failed logins within {window}s (threshold={settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD})",
                            user_id=resolved_uid,
                            username=username.lower().strip(),
                            ip_address=ip_address,
                            resource="/api/v1/auth/login",
                        )
                        if ev:
                            detected.append(ev)

                if ip_address and ip_address != "unknown":
                    ip_fails = (
                        db.query(func.count(AuditLog.id))
                        .filter(
                            AuditLog.action == "LOGIN_FAILED",
                            AuditLog.ip_address == ip_address,
                            AuditLog.created_at >= cutoff,
                        )
                        .scalar()
                        or 0
                    )
                    distinct_targets = (
                        db.query(func.count(distinct(AuditLog.username)))
                        .filter(
                            AuditLog.action == "LOGIN_FAILED",
                            AuditLog.ip_address == ip_address,
                            AuditLog.created_at >= cutoff,
                        )
                        .scalar()
                        or 0
                    )
                    if ip_fails >= settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD:
                        sev = "CRITICAL" if ip_fails >= (settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD * 2) else "HIGH"
                        ev = _upsert_security_event(
                            db,
                            event_type="IP_AUTH_BRUTE_FORCE",
                            severity=sev,
                            dedup_key=f"IP_AUTH_BRUTE_FORCE:{ip_address}",
                            description=f"Repeated failed authentication attempts from IP {ip_address}",
                            detection_reason=f"{ip_fails} failed auth attempts across {distinct_targets} account(s) from {ip_address} within {window}s",
                            user_id=resolved_uid,
                            username=username,
                            ip_address=ip_address,
                            resource="/api/v1/auth/login",
                        )
                        if ev:
                            detected.append(ev)
                    elif distinct_targets >= 2 and ip_fails >= 2:
                        # Subtle LOW-severity signal when an IP probes multiple different usernames
                        ev = _upsert_security_event(
                            db,
                            event_type="SUSPICIOUS_ACCOUNT_ACCESS",
                            severity="LOW",
                            dedup_key=f"SUSPICIOUS_MULTI_ACCOUNT_PROBE:{ip_address}",
                            description=f"IP {ip_address} probed failed authentication across {distinct_targets} distinct accounts",
                            detection_reason=f"{distinct_targets} distinct accounts failed from IP {ip_address} within {window}s",
                            ip_address=ip_address,
                            username=username,
                            resource="/api/v1/auth/login",
                        )
                        if ev:
                            detected.append(ev)

            elif act == "LOGIN_SUCCESS" and resolved_uid:
                distinct_ips = (
                    db.query(func.count(distinct(AuditLog.ip_address)))
                    .filter(
                        AuditLog.user_id == resolved_uid,
                        AuditLog.action.in_(["LOGIN_SUCCESS", "LOGIN"]),
                        AuditLog.ip_address.isnot(None),
                        AuditLog.created_at >= cutoff,
                    )
                    .scalar()
                    or 0
                )
                if distinct_ips >= settings.SUSPICIOUS_ACCOUNT_IP_THRESHOLD:
                    ev = _upsert_security_event(
                        db,
                        event_type="SUSPICIOUS_ACCOUNT_ACCESS",
                        severity="HIGH",
                        dedup_key=f"SUSPICIOUS_ACCOUNT_ACCESS:{resolved_uid}",
                        description=f"Account '{username}' logged in from {distinct_ips} distinct IPs in {window}s",
                        detection_reason=f"{distinct_ips} distinct source IPs exceeded threshold ({settings.SUSPICIOUS_ACCOUNT_IP_THRESHOLD})",
                        user_id=resolved_uid,
                        username=username,
                        ip_address=ip_address,
                        resource="/api/v1/auth/login",
                    )
                    if ev:
                        detected.append(ev)

            elif act == "UNAUTHORIZED_ACCESS":
                is_share_probe = bool(resource and str(resource).startswith("share:"))
                if is_share_probe:
                    actor_filter = AuditLog.ip_address == ip_address if ip_address else AuditLog.username == username
                    probe_cnt = (
                        db.query(func.count(AuditLog.id))
                        .filter(
                            AuditLog.action == "UNAUTHORIZED_ACCESS",
                            AuditLog.resource.like("share:%"),
                            actor_filter,
                            AuditLog.created_at >= cutoff,
                        )
                        .scalar()
                        or 0
                    )
                    if probe_cnt >= settings.SUSPICIOUS_INVALID_SHARE_THRESHOLD:
                        sev = "HIGH" if probe_cnt >= (settings.SUSPICIOUS_INVALID_SHARE_THRESHOLD * 2) else "MEDIUM"
                        ev = _upsert_security_event(
                            db,
                            event_type="INVALID_SHARE_TOKEN_PROBING",
                            severity=sev,
                            dedup_key=f"INVALID_SHARE_TOKEN_PROBING:{ip_address or username or 'anon'}",
                            description=f"Repeated invalid/revoked/expired share-link probes detected from {ip_address or 'client'}",
                            detection_reason=f"{probe_cnt} invalid share attempts within {window}s (threshold={settings.SUSPICIOUS_INVALID_SHARE_THRESHOLD})",
                            user_id=resolved_uid,
                            username=username,
                            ip_address=ip_address,
                            resource=resource,
                        )
                        if ev:
                            detected.append(ev)
                else:
                    actor_key = resolved_uid or ip_address or username or "unknown"
                    actor_cond = AuditLog.user_id == resolved_uid if resolved_uid else AuditLog.ip_address == ip_address
                    unauth_cnt = (
                        db.query(func.count(AuditLog.id))
                        .filter(
                            AuditLog.action == "UNAUTHORIZED_ACCESS",
                            or_(AuditLog.resource.is_(None), ~AuditLog.resource.like("share:%")),
                            actor_cond,
                            AuditLog.created_at >= cutoff,
                        )
                        .scalar()
                        or 0
                    )
                    if unauth_cnt >= settings.SUSPICIOUS_UNAUTHORIZED_THRESHOLD:
                        sev = "CRITICAL" if unauth_cnt >= (settings.SUSPICIOUS_UNAUTHORIZED_THRESHOLD * 2) else "HIGH"
                        ev = _upsert_security_event(
                            db,
                            event_type="REPEATED_UNAUTHORIZED_ACCESS",
                            severity=sev,
                            dedup_key=f"REPEATED_UNAUTHORIZED_ACCESS:{actor_key}",
                            description=f"Repeated unauthorized access attempts by '{username or ip_address or 'unknown'}'",
                            detection_reason=f"{unauth_cnt} denied actions within {window}s (threshold={settings.SUSPICIOUS_UNAUTHORIZED_THRESHOLD})",
                            user_id=resolved_uid,
                            username=username,
                            ip_address=ip_address,
                            resource=resource,
                        )
                        if ev:
                            detected.append(ev)

            elif act == "FILE_DOWNLOADED" and resolved_uid:
                dl_cnt = (
                    db.query(func.count(AuditLog.id))
                    .filter(
                        AuditLog.user_id == resolved_uid,
                        AuditLog.action.in_(["FILE_DOWNLOADED", "DOWNLOAD"]),
                        AuditLog.created_at >= cutoff,
                    )
                    .scalar()
                    or 0
                )
                if dl_cnt >= settings.SUSPICIOUS_DOWNLOAD_BURST_THRESHOLD:
                    sev = "HIGH" if dl_cnt >= (settings.SUSPICIOUS_DOWNLOAD_BURST_THRESHOLD * 2) else "MEDIUM"
                    ev = _upsert_security_event(
                        db,
                        event_type="UNUSUAL_DOWNLOAD_FREQUENCY",
                        severity=sev,
                        dedup_key=f"UNUSUAL_DOWNLOAD_FREQUENCY:{resolved_uid}",
                        description=f"Unusually high file download volume detected for '{username}'",
                        detection_reason=f"{dl_cnt} downloads within {window}s (threshold={settings.SUSPICIOUS_DOWNLOAD_BURST_THRESHOLD})",
                        user_id=resolved_uid,
                        username=username,
                        ip_address=ip_address,
                        resource=resource,
                    )
                    if ev:
                        detected.append(ev)

            elif act in ("PERMISSION_UPDATED", "FILE_SHARED", "SHARE_REVOKED") and resolved_uid:
                perm_cnt = (
                    db.query(func.count(AuditLog.id))
                    .filter(
                        AuditLog.user_id == resolved_uid,
                        AuditLog.action.in_(["PERMISSION_UPDATED", "FILE_SHARED", "SHARE_REVOKED"]),
                        AuditLog.created_at >= cutoff,
                    )
                    .scalar()
                    or 0
                )
                if perm_cnt >= settings.SUSPICIOUS_PERMISSION_CHANGE_THRESHOLD:
                    ev = _upsert_security_event(
                        db,
                        event_type="REPEATED_PERMISSION_CHANGES",
                        severity="MEDIUM",
                        dedup_key=f"REPEATED_PERMISSION_CHANGES:{resolved_uid}",
                        description=f"Rapid permission/sharing changes detected for '{username}'",
                        detection_reason=f"{perm_cnt} permission/share changes within {window}s (threshold={settings.SUSPICIOUS_PERMISSION_CHANGE_THRESHOLD})",
                        user_id=resolved_uid,
                        username=username,
                        ip_address=ip_address,
                        resource=resource,
                    )
                    if ev:
                        detected.append(ev)

    except Exception as exc:
        logger.warning("Suspicious activity check skipped: %s", exc)

    return detected


def run_manual_detection_scan(db: Session) -> List[SecurityEvent]:
    """Scans recent audit logs across the current detection window on Admin demand."""
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=settings.SUSPICIOUS_WINDOW_SECONDS)
    recent_rows = (
        db.query(AuditLog)
        .filter(
            AuditLog.created_at >= cutoff,
            AuditLog.action.in_([
                "LOGIN_FAILED",
                "LOGIN_SUCCESS",
                "UNAUTHORIZED_ACCESS",
                "FILE_DOWNLOADED",
                "PERMISSION_UPDATED",
                "FILE_SHARED",
                "SHARE_REVOKED",
            ]),
        )
        .order_by(AuditLog.created_at.desc())
        .all()
    )
    seen_tuples = set()
    detected_all: List[SecurityEvent] = []
    for row in recent_rows:
        sig = (row.action, row.user_id or "", row.username or "", row.ip_address or "", "share:" if (row.resource or "").startswith("share:") else "")
        if sig in seen_tuples:
            continue
        seen_tuples.add(sig)
        detected_all.extend(
            evaluate_event_trigger(
                action=row.action,
                user_id=row.user_id,
                username=row.username,
                ip_address=row.ip_address,
                resource=row.resource,
            )
        )
    return detected_all


def list_security_events(
    db: Session,
    *,
    severity: Optional[str] = None,
    event_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 15,
) -> PaginatedSecurityEventResponse:
    query = db.query(SecurityEvent)
    if severity and severity.strip():
        query = query.filter(SecurityEvent.severity == severity.strip().upper())
    if event_type and event_type.strip():
        query = query.filter(SecurityEvent.event_type == event_type.strip().upper())
    if status and status.strip():
        query = query.filter(SecurityEvent.status == status.strip().upper())
    if search and search.strip():
        pat = f"%{search.strip()}%"
        query = query.filter(
            or_(
                SecurityEvent.event_type.ilike(pat),
                SecurityEvent.username.ilike(pat),
                SecurityEvent.ip_address.ilike(pat),
                SecurityEvent.resource.ilike(pat),
                SecurityEvent.description.ilike(pat),
                SecurityEvent.detection_reason.ilike(pat),
            )
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    rows = (
        query.order_by(SecurityEvent.last_seen_at.desc(), SecurityEvent.detected_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    # Aggregate global severity counts
    counts = SecuritySeverityCounts()
    grouped = db.query(SecurityEvent.severity, SecurityEvent.status, func.count(SecurityEvent.id)).group_by(
        SecurityEvent.severity, SecurityEvent.status
    ).all()
    for sev, st, cnt in grouped:
        counts.total += cnt
        if st == "OPEN":
            counts.open_count += cnt
        s_up = (sev or "").upper()
        if s_up == "LOW":
            counts.LOW += cnt
        elif s_up == "MEDIUM":
            counts.MEDIUM += cnt
        elif s_up == "HIGH":
            counts.HIGH += cnt
        elif s_up == "CRITICAL":
            counts.CRITICAL += cnt

    return PaginatedSecurityEventResponse(
        items=[SecurityEventItem.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        counts=counts,
    )
