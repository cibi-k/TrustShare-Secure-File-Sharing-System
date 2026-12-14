"""
In-App Notification & Security Alert Service (Milestone 3 – Task III).

Persists recipient-scoped notifications in PostgreSQL `notifications` table.
Sanitizes descriptions so passwords, tokens, AWS keys, and file contents are never exposed.
"""

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.file import File
from app.models.notification import Notification
from app.models.permission import FilePermission
from app.models.user import User
from app.schemas.notification_schema import NotificationItem, PaginatedNotificationResponse
from app.services.audit_service import record_event, sanitize_text

logger = logging.getLogger("trustshare.notifications")


def create_notification(
    db: Optional[Session],
    *,
    recipient_user_id: str,
    notification_type: str,
    title: str,
    description: str,
    resource: Optional[str] = None,
    severity: str = "INFO",
    is_admin_alert: bool = False,
    delivery_channel: str = "in_app",
    delivery_status: str = "DELIVERED",
    commit: bool = True,
    isolated: bool = False,
) -> Optional[Notification]:
    """Creates a persisted PostgreSQL notification for a single recipient."""
    if not recipient_user_id:
        return None

    notif = Notification(
        recipient_user_id=recipient_user_id,
        notification_type=notification_type.strip().upper()[:64],
        severity=(severity or "INFO").strip().upper()[:20],
        title=sanitize_text(title, max_len=160) or "TrustShare Notification",
        description=sanitize_text(description, max_len=500) or "",
        resource=sanitize_text(resource, max_len=255),
        is_read=False,
        is_admin_alert=bool(is_admin_alert),
        delivery_channel=(delivery_channel or "in_app").strip().lower()[:32],
        delivery_status=(delivery_status or "DELIVERED").strip().upper()[:32],
    )

    try:
        if isolated or db is None:
            with SessionLocal() as iso_db:
                iso_db.add(notif)
                iso_db.commit()
                iso_db.refresh(notif)
        else:
            db.add(notif)
            if commit:
                db.commit()
                db.refresh(notif)
        return notif
    except Exception as exc:
        logger.warning("Failed to create notification %s: %s", notification_type, exc)
        if not isolated and db is not None:
            try:
                db.rollback()
            except Exception:
                pass
        return None


def notify_admins(
    db: Optional[Session],
    *,
    notification_type: str,
    title: str,
    description: str,
    resource: Optional[str] = None,
    severity: str = "HIGH",
    isolated: bool = True,
) -> List[Notification]:
    """Dispatches a security or administrative alert to all active Admin users."""
    created: List[Notification] = []
    try:
        query_db = db if db is not None else SessionLocal()
        try:
            admin_ids = [
                row[0]
                for row in query_db.query(User.id)
                .filter(func.lower(User.role) == "admin", User.is_active == True)
                .all()
            ]
        finally:
            if db is None:
                query_db.close()

        for admin_id in admin_ids:
            n = create_notification(
                None if isolated else db,
                recipient_user_id=admin_id,
                notification_type=notification_type,
                severity=severity,
                title=title,
                description=description,
                resource=resource,
                is_admin_alert=True,
                isolated=isolated,
                commit=True,
            )
            if n is not None:
                created.append(n)
    except Exception as exc:
        logger.warning("Failed to notify admins: %s", exc)
    return created


def generate_expiring_share_reminders(db: Session, user_id: str) -> int:
    """Generates deduplicated SHARE_EXPIRING alerts for links expiring within 24 hours."""
    if not user_id:
        return 0
    now = datetime.now(timezone.utc)
    horizon = now + timedelta(hours=24)
    created = 0
    try:
        candidates = (
            db.query(FilePermission, File)
            .join(File, FilePermission.file_id == File.id)
            .filter(
                FilePermission.is_revoked == False,
                File.is_trashed == False,
                FilePermission.expires_at.isnot(None),
                or_(
                    FilePermission.created_by_user_id == user_id,
                    FilePermission.shared_with_user_id == user_id,
                ),
            )
            .all()
        )
        for perm, file_obj in candidates:
            exp = perm.expires_at if perm.expires_at.tzinfo else perm.expires_at.replace(tzinfo=timezone.utc)
            if not (now < exp <= horizon):
                continue
            dedup_resource = f"share_expiry:{perm.id}"
            exists = (
                db.query(Notification.id)
                .filter(
                    Notification.recipient_user_id == user_id,
                    Notification.notification_type == "SHARE_EXPIRING",
                    Notification.resource == dedup_resource,
                )
                .first()
            )
            if exists:
                continue
            hours_left = max(1, int((exp - now).total_seconds() // 3600))
            n = create_notification(
                db,
                recipient_user_id=user_id,
                notification_type="SHARE_EXPIRING",
                severity="LOW",
                title=f"Share Link Expiring Soon: '{file_obj.original_name}'",
                description=f"Shared access ({perm.access_level}) expires in approximately {hours_left} hour(s).",
                resource=dedup_resource,
                delivery_channel="in_app",
                delivery_status="DELIVERED",
            )
            if n is not None:
                created += 1
    except Exception as exc:
        logger.debug("Expiring share reminder scan skipped: %s", exc)
    return created


def get_notification_delivery_status() -> Dict[str, Any]:
    """Reports honest runtime availability of notification delivery channels."""
    return {
        "in_app": {
            "enabled": True,
            "status": "ACTIVE",
            "backing_store": "PostgreSQL notifications table",
        },
        "email": {
            "enabled": False,
            "status": "NOT_CONFIGURED",
            "detail": "No external SMTP or AWS SES provider is configured; only in-app notifications are dispatched.",
        },
    }


def get_unread_count(db: Session, user_id: str) -> int:
    generate_expiring_share_reminders(db, user_id)
    return (
        db.query(func.count(Notification.id))
        .filter(Notification.recipient_user_id == user_id, Notification.is_read == False)
        .scalar()
        or 0
    )


def list_user_notifications(
    db: Session,
    *,
    recipient_user_id: str,
    unread_only: bool = False,
    notification_type: Optional[str] = None,
    severity: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 15,
) -> PaginatedNotificationResponse:
    generate_expiring_share_reminders(db, recipient_user_id)
    query = db.query(Notification).filter(Notification.recipient_user_id == recipient_user_id)

    if unread_only:
        query = query.filter(Notification.is_read == False)
    if notification_type and notification_type.strip():
        query = query.filter(Notification.notification_type == notification_type.strip().upper())
    if severity and severity.strip():
        query = query.filter(Notification.severity == severity.strip().upper())
    if search and search.strip():
        pat = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Notification.title.ilike(pat),
                Notification.description.ilike(pat),
                Notification.resource.ilike(pat),
                Notification.notification_type.ilike(pat),
            )
        )

    total = query.count()
    unread_count = get_unread_count(db, recipient_user_id)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    rows = (
        query.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PaginatedNotificationResponse(
        items=[NotificationItem.model_validate(r) for r in rows],
        total=total,
        unread_count=unread_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def list_admin_security_notifications(
    db: Session,
    *,
    severity: Optional[str] = None,
    notification_type: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 15,
) -> PaginatedNotificationResponse:
    query = db.query(Notification).filter(
        or_(
            Notification.is_admin_alert == True,
            Notification.severity.in_(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
            Notification.notification_type.in_(["SUSPICIOUS_LOGIN", "SECURITY_WARNING", "ADMIN_ALERT"]),
        )
    )
    if notification_type and notification_type.strip():
        query = query.filter(Notification.notification_type == notification_type.strip().upper())
    if severity and severity.strip():
        query = query.filter(Notification.severity == severity.strip().upper())
    if search and search.strip():
        pat = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Notification.title.ilike(pat),
                Notification.description.ilike(pat),
                Notification.resource.ilike(pat),
            )
        )

    total = query.count()
    unread_count = query.filter(Notification.is_read == False).count()
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    rows = (
        query.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PaginatedNotificationResponse(
        items=[NotificationItem.model_validate(r) for r in rows],
        total=total,
        unread_count=unread_count,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def mark_notification_read(
    db: Session,
    *,
    notification_id: str,
    current_user: User,
    request: Optional[Request] = None,
) -> Notification:
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    if notif.recipient_user_id != current_user.id:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked attempt to access/mark notification '{notification_id}' belonging to another user",
            user=current_user,
            resource=f"notification:{notification_id}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to modify this notification")

    if not notif.is_read:
        notif.is_read = True
        notif.read_at = datetime.now(timezone.utc)
        db.add(notif)
        db.commit()
        db.refresh(notif)
    return notif


def mark_all_notifications_read(db: Session, *, user_id: str) -> int:
    now = datetime.now(timezone.utc)
    updated = (
        db.query(Notification)
        .filter(Notification.recipient_user_id == user_id, Notification.is_read == False)
        .update({"is_read": True, "read_at": now}, synchronize_session=False)
    )
    db.commit()
    return int(updated or 0)
