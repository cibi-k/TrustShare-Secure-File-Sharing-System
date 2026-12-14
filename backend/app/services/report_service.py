"""
File Activity & Security Reporting Service (Milestone 3 – Task IV).

Computes analytics and downloadable CSV reports directly from live PostgreSQL
`audit_logs`, `security_events`, and `users` records.
"""

import csv
import io
import math
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.security_event import SecurityEvent
from app.models.user import User
from app.services.audit_service import _parse_date_bound, expand_action_filter

_UPLOAD_ACTIONS = {"FILE_UPLOADED", "UPLOAD"}
_DOWNLOAD_ACTIONS = {"FILE_DOWNLOADED", "DOWNLOAD", "SHARED_DOWNLOAD"}
_SHARE_ACTIONS = {"FILE_SHARED", "SHARE"}
_DELETE_ACTIONS = {"FILE_DELETED", "DELETE", "SOFT_DELETE", "PERMANENT_DELETE"}
_FILE_ALL_ACTIONS = _UPLOAD_ACTIONS | _DOWNLOAD_ACTIONS | _SHARE_ACTIONS | _DELETE_ACTIONS | {
    "FILE_ACCESSED",
    "INTEGRITY_VERIFY",
    "S3_PRESIGNED_URL",
}

_LOGIN_OK_ACTIONS = {"LOGIN_SUCCESS", "LOGIN"}
_LOGIN_FAIL_ACTIONS = {"LOGIN_FAILED"}
_UNAUTH_ACTIONS = {"UNAUTHORIZED_ACCESS"}
_PERM_ACTIONS = {"PERMISSION_UPDATED", "USER_STATUS_CHANGE"}
_REVOKE_ACTIONS = {"SHARE_REVOKED", "SHARE_REVOKE"}
_SECURITY_ALL_ACTIONS = _LOGIN_OK_ACTIONS | _LOGIN_FAIL_ACTIONS | _UNAUTH_ACTIONS | _PERM_ACTIONS | _REVOKE_ACTIONS


def _date_label(dt: Optional[datetime]) -> str:
    if not dt:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if dt.tzinfo is None:
        return dt.strftime("%Y-%m-%d")
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%d")


def _filtered_audit_rows(
    db: Session,
    *,
    allowed_actions: set[str],
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    user_id: Optional[str] = None,
    event_type: Optional[str] = None,
):
    query = db.query(AuditLog, User).outerjoin(User, AuditLog.user_id == User.id)

    expanded = expand_action_filter(event_type)
    if expanded:
        query = query.filter(AuditLog.action.in_(expanded))
    else:
        query = query.filter(AuditLog.action.in_(sorted(allowed_actions)))

    if user_id and user_id.strip():
        query = query.filter(AuditLog.user_id == user_id.strip())

    dt_from = _parse_date_bound(date_from, end_of_day=False)
    if dt_from is not None:
        query = query.filter(AuditLog.created_at >= dt_from)

    dt_to = _parse_date_bound(date_to, end_of_day=True)
    if dt_to is not None:
        query = query.filter(AuditLog.created_at <= dt_to)

    return query.order_by(AuditLog.created_at.desc()).all()


def build_file_activity_report(
    db: Session,
    *,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    user_id: Optional[str] = None,
    event_type: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
) -> Dict[str, Any]:
    rows = _filtered_audit_rows(
        db,
        allowed_actions=_FILE_ALL_ACTIONS,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
    )

    search_needle = search.strip().lower() if search and search.strip() else ""
    if search_needle:
        rows = [
            (log, usr)
            for log, usr in rows
            if search_needle in (log.action or "").lower()
            or search_needle in (log.resource or "").lower()
            or search_needle in (log.details or "").lower()
            or search_needle in ((usr.email if usr else log.username) or "").lower()
        ]

    total_uploaded = 0
    total_downloaded = 0
    total_shared = 0
    total_deleted = 0
    success_count = 0
    failure_count = 0

    by_date: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {"uploads": 0, "downloads": 0, "shares": 0, "deletes": 0, "other": 0, "total": 0}
    )
    by_user: Dict[str, Dict[str, Any]] = {}
    all_operations: List[Dict[str, Any]] = []

    for log, usr in rows:
        act = (log.action or "").upper()
        st = (log.status or "SUCCESS").upper()
        day = _date_label(log.created_at)

        if st == "SUCCESS":
            success_count += 1
        else:
            failure_count += 1

        if act in _UPLOAD_ACTIONS:
            total_uploaded += 1
            by_date[day]["uploads"] += 1
        elif act in _DOWNLOAD_ACTIONS:
            total_downloaded += 1
            by_date[day]["downloads"] += 1
        elif act in _SHARE_ACTIONS:
            total_shared += 1
            by_date[day]["shares"] += 1
        elif act in _DELETE_ACTIONS:
            total_deleted += 1
            by_date[day]["deletes"] += 1
        else:
            by_date[day]["other"] += 1
        by_date[day]["total"] += 1

        ukey = log.user_id or (log.username or "system")
        if ukey not in by_user:
            by_user[ukey] = {
                "user_id": log.user_id,
                "email": usr.email if usr else (log.username or "System"),
                "full_name": usr.full_name if usr else (log.username or "System"),
                "uploads": 0,
                "downloads": 0,
                "shares": 0,
                "deletes": 0,
                "total": 0,
                "failures": 0,
            }
        u_entry = by_user[ukey]
        if act in _UPLOAD_ACTIONS:
            u_entry["uploads"] += 1
        elif act in _DOWNLOAD_ACTIONS:
            u_entry["downloads"] += 1
        elif act in _SHARE_ACTIONS:
            u_entry["shares"] += 1
        elif act in _DELETE_ACTIONS:
            u_entry["deletes"] += 1
        if st != "SUCCESS":
            u_entry["failures"] += 1
        u_entry["total"] += 1

        all_operations.append(
            {
                "id": log.id,
                "event_type": log.action,
                "user_email": usr.email if usr else (log.username or "System"),
                "resource": log.resource or "—",
                "status": st,
                "details": log.details,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
        )

    date_series = [{"date": d, **by_date[d]} for d in sorted(by_date.keys())]
    user_rows = sorted(by_user.values(), key=lambda x: x["total"], reverse=True)

    safe_page_size = max(1, min(200, page_size))
    safe_page = max(1, page)
    total_ops = len(all_operations)
    total_pages = max(1, math.ceil(total_ops / safe_page_size)) if total_ops > 0 else 1
    offset = (safe_page - 1) * safe_page_size
    recent_operations = all_operations[offset : offset + safe_page_size]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "filters": {
            "date_from": date_from,
            "date_to": date_to,
            "user_id": user_id,
            "event_type": event_type,
            "search": search,
        },
        "summary": {
            "total_events": len(rows),
            "total_uploaded": total_uploaded,
            "total_downloaded": total_downloaded,
            "total_shared": total_shared,
            "total_deleted": total_deleted,
            "success_count": success_count,
            "failure_count": failure_count,
        },
        "activity_by_date": date_series,
        "activity_by_user": user_rows,
        "most_active_users": user_rows[:5],
        "recent_operations": recent_operations,
        "operations_pagination": {
            "total": total_ops,
            "page": safe_page,
            "page_size": safe_page_size,
            "total_pages": total_pages,
        },
    }


def build_security_report(
    db: Session,
    *,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    user_id: Optional[str] = None,
    event_type: Optional[str] = None,
    severity: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 50,
) -> Dict[str, Any]:
    rows = _filtered_audit_rows(
        db,
        allowed_actions=_SECURITY_ALL_ACTIONS,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
    )

    sec_q = db.query(SecurityEvent)
    if user_id and user_id.strip():
        sec_q = sec_q.filter(SecurityEvent.user_id == user_id.strip())
    if severity and severity.strip():
        sec_q = sec_q.filter(SecurityEvent.severity == severity.strip().upper())
    dt_from = _parse_date_bound(date_from, end_of_day=False)
    if dt_from is not None:
        sec_q = sec_q.filter(SecurityEvent.detected_at >= dt_from)
    dt_to = _parse_date_bound(date_to, end_of_day=True)
    if dt_to is not None:
        sec_q = sec_q.filter(SecurityEvent.detected_at <= dt_to)
    sec_events = sec_q.order_by(SecurityEvent.last_seen_at.desc()).all()

    search_needle = search.strip().lower() if search and search.strip() else ""
    if search_needle:
        sec_events = [
            ev
            for ev in sec_events
            if search_needle in (ev.event_type or "").lower()
            or search_needle in (ev.username or "").lower()
            or search_needle in (ev.resource or "").lower()
            or search_needle in (ev.description or "").lower()
            or search_needle in (ev.detection_reason or "").lower()
        ]

    successful_logins = 0
    failed_logins = 0
    unauthorized_access = 0
    permission_changes = 0
    share_revocations = 0

    over_time: Dict[str, Dict[str, int]] = defaultdict(
        lambda: {
            "successful_logins": 0,
            "failed_logins": 0,
            "unauthorized_access": 0,
            "permission_changes": 0,
            "share_revocations": 0,
            "suspicious_events": 0,
        }
    )

    for log, _ in rows:
        act = (log.action or "").upper()
        day = _date_label(log.created_at)
        if act in _LOGIN_OK_ACTIONS:
            successful_logins += 1
            over_time[day]["successful_logins"] += 1
        elif act in _LOGIN_FAIL_ACTIONS:
            failed_logins += 1
            over_time[day]["failed_logins"] += 1
        elif act in _UNAUTH_ACTIONS:
            unauthorized_access += 1
            over_time[day]["unauthorized_access"] += 1
        elif act in _PERM_ACTIONS:
            permission_changes += 1
            over_time[day]["permission_changes"] += 1
        elif act in _REVOKE_ACTIONS:
            share_revocations += 1
            over_time[day]["share_revocations"] += 1

    severity_counts = {"LOW": 0, "MEDIUM": 0, "HIGH": 0, "CRITICAL": 0}
    for sev_ev in sec_events:
        sev_key = (sev_ev.severity or "LOW").upper()
        if sev_key in severity_counts:
            severity_counts[sev_key] += 1
        day = _date_label(sev_ev.detected_at)
        over_time[day]["suspicious_events"] += 1

    safe_page_size = max(1, min(200, page_size))
    safe_page = max(1, page)
    total_sec = len(sec_events)
    total_pages = max(1, math.ceil(total_sec / safe_page_size)) if total_sec > 0 else 1
    offset = (safe_page - 1) * safe_page_size
    paged_sec_events = sec_events[offset : offset + safe_page_size]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "filters": {
            "date_from": date_from,
            "date_to": date_to,
            "user_id": user_id,
            "event_type": event_type,
            "severity": severity,
            "search": search,
        },
        "summary": {
            "successful_logins": successful_logins,
            "failed_logins": failed_logins,
            "unauthorized_access": unauthorized_access,
            "permission_changes": permission_changes,
            "share_revocations": share_revocations,
            "suspicious_events": len(sec_events),
        },
        "events_by_severity": severity_counts,
        "security_activity_over_time": [{"date": d, **over_time[d]} for d in sorted(over_time.keys())],
        "security_events": [
            {
                "id": ev.id,
                "event_type": ev.event_type,
                "severity": ev.severity,
                "username": ev.username or "Unknown",
                "ip_address": ev.ip_address or "—",
                "resource": ev.resource or "—",
                "description": ev.description,
                "detection_reason": ev.detection_reason,
                "occurrence_count": ev.occurrence_count,
                "status": ev.status,
                "detected_at": ev.detected_at.isoformat() if ev.detected_at else None,
            }
            for ev in paged_sec_events
        ],
        "events_pagination": {
            "total": total_sec,
            "page": safe_page,
            "page_size": safe_page_size,
            "total_pages": total_pages,
        },
    }


def export_file_activity_csv(report: Dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["TrustShare File Activity Report", f"Generated UTC: {report['generated_at']}"])
    writer.writerow([])
    writer.writerow(["Summary Metric", "Count"])
    s = report["summary"]
    writer.writerow(["Total File Events", s["total_events"]])
    writer.writerow(["Total Uploaded", s["total_uploaded"]])
    writer.writerow(["Total Downloaded", s["total_downloaded"]])
    writer.writerow(["Total Shared", s["total_shared"]])
    writer.writerow(["Total Deleted", s["total_deleted"]])
    writer.writerow(["Successful Operations", s["success_count"]])
    writer.writerow(["Failed Operations", s["failure_count"]])
    writer.writerow([])
    writer.writerow(["Event ID", "Event Type", "User Email", "Resource", "Status", "Details", "Timestamp"])
    for row in report["recent_operations"]:
        writer.writerow([
            row["id"],
            row["event_type"],
            row["user_email"],
            row["resource"],
            row["status"],
            row["details"],
            row["created_at"] or "",
        ])
    return buf.getvalue()


def export_security_csv(report: Dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["TrustShare Security Report", f"Generated UTC: {report['generated_at']}"])
    writer.writerow([])
    writer.writerow(["Summary Metric", "Count"])
    s = report["summary"]
    writer.writerow(["Successful Logins", s["successful_logins"]])
    writer.writerow(["Failed Logins", s["failed_logins"]])
    writer.writerow(["Unauthorized Access Attempts", s["unauthorized_access"]])
    writer.writerow(["Permission Changes", s["permission_changes"]])
    writer.writerow(["Share Revocations", s["share_revocations"]])
    writer.writerow(["Suspicious Events Detected", s["suspicious_events"]])
    writer.writerow([])
    writer.writerow(["Severity", "Event Count"])
    for sev, cnt in report["events_by_severity"].items():
        writer.writerow([sev, cnt])
    writer.writerow([])
    writer.writerow(["Event ID", "Event Type", "Severity", "User", "IP", "Resource", "Status", "Occurrences", "Detection Reason", "Detected At"])
    for ev in report["security_events"]:
        writer.writerow([
            ev["id"],
            ev["event_type"],
            ev["severity"],
            ev["username"],
            ev["ip_address"],
            ev["resource"],
            ev["status"],
            ev["occurrence_count"],
            ev["detection_reason"],
            ev["detected_at"] or "",
        ])
    return buf.getvalue()
