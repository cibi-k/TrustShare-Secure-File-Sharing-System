from typing import Optional
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.schemas.notification_schema import (
    NotificationItem,
    PaginatedNotificationResponse,
    UnreadCountResponse,
)
from app.services.auth_service import get_current_user, require_admin
from app.services.notification_service import (
    get_notification_delivery_status,
    get_unread_count,
    list_admin_security_notifications,
    list_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)

router = APIRouter()


@router.get("/delivery-status")
def read_notification_delivery_status(
    current_user: User = Depends(get_current_user),
):
    """Report actual delivery channel status (in-app active vs unconfigured email)."""
    return get_notification_delivery_status()


@router.get("/", response_model=PaginatedNotificationResponse)
def get_my_notifications(
    unread_only: bool = Query(False),
    notification_type: Optional[str] = Query(None, max_length=64),
    severity: Optional[str] = Query(None, max_length=20),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve paginated notifications strictly scoped to the authenticated recipient."""
    return list_user_notifications(
        db,
        recipient_user_id=current_user.id,
        unread_only=unread_only,
        notification_type=notification_type,
        severity=severity,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/unread-count", response_model=UnreadCountResponse)
def read_unread_notification_count(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lightweight unread notification count for Navbar badge updates."""
    return UnreadCountResponse(unread_count=get_unread_count(db, current_user.id))


@router.patch("/read-all")
def mark_all_as_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark all unread notifications for the authenticated user as read."""
    count = mark_all_notifications_read(db, user_id=current_user.id)
    return {"message": f"Marked {count} notification(s) as read", "updated_count": count}


@router.patch("/{notification_id}/read", response_model=NotificationItem)
def mark_single_notification_read(
    notification_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a specific notification belonging to the current user as read."""
    return mark_notification_read(
        db,
        notification_id=notification_id,
        current_user=current_user,
        request=request,
    )


@router.get("/admin/security", response_model=PaginatedNotificationResponse)
def get_admin_security_notifications(
    severity: Optional[str] = Query(None, max_length=20),
    notification_type: Optional[str] = Query(None, max_length=64),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Review system-wide security alerts and critical notifications."""
    return list_admin_security_notifications(
        db,
        severity=severity,
        notification_type=notification_type,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/admin/email-logs")
def get_admin_email_delivery_logs(
    status_filter: Optional[str] = Query(None, alias="status", max_length=32),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Inspect transactional Resend email delivery statuses and history."""
    from sqlalchemy import func
    from app.models.email_log import EmailDeliveryLog

    grouped = (
        db.query(EmailDeliveryLog.status, func.count(EmailDeliveryLog.id))
        .group_by(EmailDeliveryLog.status)
        .all()
    )
    status_counts = {st: cnt for st, cnt in grouped}

    query = db.query(EmailDeliveryLog)
    if status_filter and status_filter.strip():
        query = query.filter(EmailDeliveryLog.status == status_filter.strip().upper())

    rows = query.order_by(EmailDeliveryLog.created_at.desc()).limit(limit).all()
    return {
        "posture": get_notification_delivery_status(),
        "status_counts": status_counts,
        "items": [
            {
                "id": r.id,
                "recipient_email": r.recipient_email,
                "email_type": r.email_type,
                "subject": r.subject,
                "provider": r.provider,
                "status": r.status,
                "provider_message_id": r.provider_message_id,
                "error_message": r.error_message,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }
