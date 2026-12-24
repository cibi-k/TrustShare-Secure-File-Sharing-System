"""
Centralized Activity Monitoring (Task 1) and Audit Logging Workflow (Task 2) Service.

- Persists unified activity & security audit events in PostgreSQL `audit_logs`.
- Sanitizes text strictly so passwords, JWTs, AWS keys, and file contents are never stored.
- Prevents duplicate records within the same request context.
- Supports isolated commits for failed/unauthorized HTTP attempts (401/403/404/400).
- Provides shared filtered + paginated querying for Activity Monitoring and Admin Audit Logs.
"""

import logging
import math
import re
from datetime import datetime, time as dt_time, timezone
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import Request
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.mongodb import log_mongo_event
from app.core.security import get_trusted_client_ip
from app.models.audit import AuditLog
from app.models.user import User
from app.schemas.audit_schema import (
    ActivityAuditItem,
    ActivitySummaryStats,
    PaginatedActivityAuditResponse,
)

logger = logging.getLogger("trustshare.audit")

# Synonym groups keep historical Milestone 1/2 rows seamlessly queryable under Task 2 names
_SYNONYM_GROUPS: List[Set[str]] = [
    {"LOGIN_SUCCESS", "LOGIN"},
    {"LOGIN_FAILED"},
    {"LOGOUT"},
    {"REGISTER"},
    {"FILE_UPLOADED", "UPLOAD"},
    {"FILE_DOWNLOADED", "DOWNLOAD", "SHARED_DOWNLOAD"},
    {"FILE_DELETED", "DELETE", "SOFT_DELETE", "PERMANENT_DELETE"},
    {"FILE_SHARED", "SHARE"},
    {"PERMISSION_UPDATED", "UPDATE"},
    {"SHARE_REVOKED", "SHARE_REVOKE"},
    {"UNAUTHORIZED_ACCESS"},
    {"FILE_ACCESSED"},
    {"FOLDER_CREATED", "CREATE_FOLDER"},
    {"FOLDER_DELETED", "DELETE_FOLDER"},
    {"USER_STATUS_CHANGE"},
    {"INTEGRITY_VERIFY"},
    {"S3_PRESIGNED_URL"},
]

_DEFAULT_CATEGORY_BY_ACTION: Dict[str, str] = {
    "LOGIN_SUCCESS": "AUTH",
    "LOGIN": "AUTH",
    "LOGIN_FAILED": "AUTH",
    "LOGOUT": "AUTH",
    "REGISTER": "AUTH",
    "FILE_UPLOADED": "FILE",
    "UPLOAD": "FILE",
    "FILE_DOWNLOADED": "FILE",
    "DOWNLOAD": "FILE",
    "FILE_ACCESSED": "FILE",
    "FILE_DELETED": "FILE",
    "DELETE": "FILE",
    "INTEGRITY_VERIFY": "FILE",
    "S3_PRESIGNED_URL": "FILE",
    "FOLDER_CREATED": "FILE",
    "FOLDER_DELETED": "FILE",
    "FILE_SHARED": "SHARING",
    "SHARE": "SHARING",
    "PERMISSION_UPDATED": "SHARING",
    "SHARE_REVOKED": "SHARING",
    "SHARE_REVOKE": "SHARING",
    "USER_STATUS_CHANGE": "ADMIN",
    "UNAUTHORIZED_ACCESS": "SECURITY",
}

_SENSITIVE_PATTERNS = [
    (re.compile(r"Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+", re.IGNORECASE), "Bearer [REDACTED]"),
    (re.compile(r"\beyJ[A-Za-z0-9\-_]{8,}\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+"), "[REDACTED_JWT]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"(?i)(password|passwd|secret|aws_secret_access_key|access_token)\s*[:=]\s*[^\s,;]+"), r"\1=[REDACTED]"),
]


def sanitize_text(value: Optional[str], max_len: int = 500) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip()
    for pattern, repl in _SENSITIVE_PATTERNS:
        cleaned = pattern.sub(repl, cleaned)
    return cleaned[:max_len]


def extract_request_meta(request: Optional[Request]) -> Tuple[Optional[str], Optional[str]]:
    if request is None:
        return None, None
    ip = get_trusted_client_ip(request)
    ua = request.headers.get("user-agent") if getattr(request, "headers", None) else None
    return (ip[:45] if ip else None), (ua[:250] if ua else None)


def expand_action_filter(action_value: Optional[str]) -> Optional[List[str]]:
    if not action_value or not action_value.strip():
        return None
    normalized = action_value.strip().upper()
    for grp in _SYNONYM_GROUPS:
        if normalized in grp:
            return sorted(grp)
    return [normalized]


def _should_skip_duplicate(
    request: Optional[Request],
    action: str,
    user_id: Optional[str],
    resource: Optional[str],
    status: str,
) -> bool:
    if request is None or not hasattr(request, "state"):
        return False
    seen = getattr(request.state, "_audit_dedup_keys", None)
    if seen is None:
        seen = set()
        request.state._audit_dedup_keys = seen
    dedup_key = (action, user_id or "", resource or "", status)
    if dedup_key in seen:
        return True
    seen.add(dedup_key)
    return False


def record_event(
    db: Optional[Session],
    *,
    action: str,
    details: str,
    user: Optional[User] = None,
    user_id: Optional[str] = None,
    organization_id: Optional[str] = None,
    username: Optional[str] = None,
    file_id: Optional[str] = None,
    resource: Optional[str] = None,
    status: str = "SUCCESS",
    activity_category: Optional[str] = None,
    request: Optional[Request] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
    commit: bool = True,
    isolated: bool = False,
) -> Optional[AuditLog]:
    """
    Records an activity monitoring & audit log event safely in PostgreSQL `audit_logs`
    (plus non-blocking MongoDB mirror when reachable). Never logs sensitive secrets.
    """
    normalized_action = action.strip().upper()[:50]
    normalized_status = status.strip().upper()[:20] if status else "SUCCESS"
    resolved_user_id = user.id if user is not None else user_id
    resolved_username = sanitize_text(
        (user.email if user is not None else username) or "System",
        max_len=255,
    )
    resolved_resource = sanitize_text(resource, max_len=255)
    resolved_details = sanitize_text(details, max_len=500)
    resolved_category = (
        activity_category.strip().upper()[:32]
        if activity_category
        else _DEFAULT_CATEGORY_BY_ACTION.get(normalized_action, "SYSTEM")
    )

    req_ip, req_ua = extract_request_meta(request)
    final_ip = (ip_address or req_ip or None)
    final_ua = (user_agent or req_ua or None)
    if final_ip:
        final_ip = final_ip[:45]
    if final_ua:
        final_ua = final_ua[:250]

    if _should_skip_duplicate(request, normalized_action, resolved_user_id, resolved_resource, normalized_status):
        return None

    log_row = AuditLog(
        user_id=resolved_user_id,
        organization_id=organization_id,
        username=resolved_username,
        file_id=file_id,
        action=normalized_action,
        activity_category=resolved_category,
        resource=resolved_resource,
        status=normalized_status,
        ip_address=final_ip,
        user_agent=final_ua,
        details=resolved_details,
    )

    try:
        if isolated or db is None:
            with SessionLocal() as isolated_db:
                isolated_db.add(log_row)
                isolated_db.commit()
                isolated_db.refresh(log_row)
        else:
            db.add(log_row)
            if commit:
                db.commit()
                db.refresh(log_row)
    except Exception as exc:
        logger.warning("Failed to persist audit event %s: %s", normalized_action, exc)
        if not isolated and db is not None:
            try:
                db.rollback()
            except Exception:
                pass
        return None

    mongo_collection = (
        "security_audit_events"
        if resolved_category in ("SECURITY", "ADMIN") or normalized_status != "SUCCESS"
        else ("file_activity_logs" if resolved_category in ("FILE", "SHARING") else "user_activity_logs")
    )
    log_mongo_event(
        mongo_collection,
        {
            "action": normalized_action,
            "activity_category": resolved_category,
            "status": normalized_status,
            "user_id": resolved_user_id,
            "username": resolved_username,
            "file_id": file_id,
            "resource": resolved_resource,
            "ip_address": final_ip,
            "details": resolved_details,
        },
    )

    if isolated or db is None or commit:
        try:
            from app.services.detection_service import evaluate_event_trigger

            evaluate_event_trigger(
                action=normalized_action,
                user_id=resolved_user_id,
                username=resolved_username,
                ip_address=final_ip,
                resource=resolved_resource,
            )
        except Exception as exc:
            logger.debug("Detection trigger skipped: %s", exc)

    return log_row


def _parse_date_bound(raw: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not raw or not raw.strip():
        return None
    text_val = raw.strip()
    try:
        if len(text_val) == 10:
            parsed_date = datetime.strptime(text_val, "%Y-%m-%d").date()
            bound_time = dt_time.max if end_of_day else dt_time.min
            return datetime.combine(parsed_date, bound_time).replace(tzinfo=timezone.utc)
        dt = datetime.fromisoformat(text_val.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def compute_summary_stats(
    db: Session,
    scoped_user_id: Optional[str] = None,
    scoped_organization_id: Optional[str] = None,
) -> ActivitySummaryStats:
    """Computes concise activity/audit breakdown counts directly in PostgreSQL."""
    base_q = db.query(AuditLog.action, AuditLog.status, func.count(AuditLog.id))
    if scoped_user_id is not None:
        base_q = base_q.filter(AuditLog.user_id == scoped_user_id)
    if scoped_organization_id is not None:
        base_q = base_q.filter(AuditLog.organization_id == scoped_organization_id)
    grouped = base_q.group_by(AuditLog.action, AuditLog.status).all()

    summary = ActivitySummaryStats()
    for action_name, status_val, cnt in grouped:
        act = (action_name or "").upper()
        st = (status_val or "SUCCESS").upper()
        summary.total_activities += cnt
        if act in ("LOGIN_SUCCESS", "LOGIN", "LOGOUT", "REGISTER"):
            summary.login_activities += cnt
        if act == "LOGIN_FAILED" or (act in ("LOGIN_SUCCESS", "LOGIN") and st == "FAILURE"):
            summary.failed_logins += cnt
        if act in (
            "FILE_UPLOADED",
            "UPLOAD",
            "FILE_DOWNLOADED",
            "DOWNLOAD",
            "FILE_DELETED",
            "DELETE",
            "FILE_ACCESSED",
            "INTEGRITY_VERIFY",
            "S3_PRESIGNED_URL",
            "FOLDER_CREATED",
            "FOLDER_DELETED",
        ):
            summary.file_activities += cnt
        if act in ("FILE_SHARED", "SHARE", "PERMISSION_UPDATED", "SHARE_REVOKED", "SHARE_REVOKE"):
            summary.sharing_activities += cnt
        if act == "UNAUTHORIZED_ACCESS" or st == "DENIED":
            summary.unauthorized_attempts += cnt
        if act == "USER_STATUS_CHANGE":
            summary.admin_activities += cnt

    return summary


def query_activity_audit_logs(
    db: Session,
    *,
    scoped_user_id: Optional[str] = None,
    scoped_organization_id: Optional[str] = None,
    scope_label: str = "mine",
    search: Optional[str] = None,
    action: Optional[str] = None,
    category: Optional[str] = None,
    status: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    page: int = 1,
    page_size: int = 15,
) -> PaginatedActivityAuditResponse:
    """Queries filtered and paginated activity/audit records from PostgreSQL."""
    query = db.query(AuditLog, User).outerjoin(User, AuditLog.user_id == User.id)

    if scoped_user_id is not None:
        query = query.filter(AuditLog.user_id == scoped_user_id)
    if scoped_organization_id is not None:
        query = query.filter(AuditLog.organization_id == scoped_organization_id)

    expanded_actions = expand_action_filter(action)
    if expanded_actions:
        query = query.filter(AuditLog.action.in_(expanded_actions))

    if category and category.strip():
        query = query.filter(AuditLog.activity_category == category.strip().upper())

    if status and status.strip():
        query = query.filter(AuditLog.status == status.strip().upper())

    dt_from = _parse_date_bound(date_from, end_of_day=False)
    if dt_from is not None:
        query = query.filter(AuditLog.created_at >= dt_from)

    dt_to = _parse_date_bound(date_to, end_of_day=True)
    if dt_to is not None:
        query = query.filter(AuditLog.created_at <= dt_to)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                AuditLog.action.ilike(pattern),
                AuditLog.details.ilike(pattern),
                AuditLog.resource.ilike(pattern),
                AuditLog.username.ilike(pattern),
                AuditLog.ip_address.ilike(pattern),
                User.email.ilike(pattern),
                User.full_name.ilike(pattern),
            )
        )

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    offset = (page - 1) * page_size
    rows = (
        query.order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .offset(offset)
        .limit(page_size)
        .all()
    )

    items = [
        ActivityAuditItem(
            id=log.id,
            user_id=log.user_id,
            username=log.username or (usr.email if usr else "System"),
            user_email=(usr.email if usr else (log.username or "System")),
            user_name=(usr.full_name if usr else (log.username or "System")),
            file_id=log.file_id,
            action=log.action,
            event_type=log.action,
            activity_category=getattr(log, "activity_category", None) or _DEFAULT_CATEGORY_BY_ACTION.get(log.action, "SYSTEM"),
            resource=getattr(log, "resource", None),
            status=getattr(log, "status", None) or "SUCCESS",
            ip_address=log.ip_address,
            details=log.details,
            created_at=log.created_at,
        )
        for log, usr in rows
    ]

    summary = compute_summary_stats(
        db,
        scoped_user_id=scoped_user_id,
        scoped_organization_id=scoped_organization_id,
    )
    return PaginatedActivityAuditResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        scope=scope_label,
        summary=summary,
    )
