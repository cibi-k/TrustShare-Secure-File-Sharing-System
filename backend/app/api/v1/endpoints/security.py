from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.security_event import SecurityEvent
from app.models.user import User
from app.schemas.notification_schema import (
    PaginatedSecurityEventResponse,
    SecurityEventItem,
    SecurityEventStatusUpdate,
)
from app.services.audit_service import record_event
from app.services.auth_service import require_admin
from app.services.detection_service import list_security_events, run_manual_detection_scan

router = APIRouter()


@router.get("/events", response_model=PaginatedSecurityEventResponse)
def get_security_events(
    severity: Optional[str] = Query(None, max_length=20),
    event_type: Optional[str] = Query(None, max_length=64),
    status_filter: Optional[str] = Query(None, alias="status", max_length=20),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Retrieve detected suspicious activity & security events."""
    return list_security_events(
        db,
        severity=severity,
        event_type=event_type,
        status=status_filter,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/thresholds")
def get_detection_thresholds(
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Inspect active configurable suspicious-activity detection thresholds."""
    return {
        "window_seconds": settings.SUSPICIOUS_WINDOW_SECONDS,
        "failed_login_threshold": settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD,
        "unauthorized_access_threshold": settings.SUSPICIOUS_UNAUTHORIZED_THRESHOLD,
        "invalid_share_probe_threshold": settings.SUSPICIOUS_INVALID_SHARE_THRESHOLD,
        "download_burst_threshold": settings.SUSPICIOUS_DOWNLOAD_BURST_THRESHOLD,
        "permission_change_threshold": settings.SUSPICIOUS_PERMISSION_CHANGE_THRESHOLD,
        "account_distinct_ip_threshold": settings.SUSPICIOUS_ACCOUNT_IP_THRESHOLD,
    }


@router.post("/evaluate")
def trigger_detection_scan(
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Run suspicious activity detection across the active window."""
    detected = run_manual_detection_scan(db)
    record_event(
        db,
        action="USER_STATUS_CHANGE",
        details=f"Admin ran suspicious activity scan ({len(detected)} event(s) evaluated)",
        user=admin_user,
        resource="/api/v1/security/evaluate",
        status="SUCCESS",
        activity_category="ADMIN",
        request=request,
    )
    return {
        "message": f"Security scan complete ({len(detected)} active alert(s) evaluated)",
        "evaluated_count": len(detected),
    }


@router.patch("/events/{event_id}/status", response_model=SecurityEventItem)
def update_security_event_status(
    event_id: str,
    body: SecurityEventStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Acknowledge or resolve a detected suspicious activity event."""
    normalized = (body.status or "").strip().upper()
    if normalized not in ("OPEN", "ACKNOWLEDGED", "RESOLVED"):
        raise HTTPException(status_code=400, detail="Status must be OPEN, ACKNOWLEDGED, or RESOLVED.")

    ev = db.query(SecurityEvent).filter(SecurityEvent.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Security event not found")

    ev.status = normalized
    db.add(ev)
    record_event(
        db,
        action="PERMISSION_UPDATED",
        details=f"Admin marked security event '{ev.event_type}' as {normalized}",
        user=admin_user,
        resource=f"security_event:{ev.id[:8]}",
        status="SUCCESS",
        activity_category="ADMIN",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(ev)
    return SecurityEventItem.model_validate(ev)
