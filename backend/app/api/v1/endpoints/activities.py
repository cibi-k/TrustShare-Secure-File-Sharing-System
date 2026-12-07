from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.schemas.audit_schema import PaginatedActivityAuditResponse
from app.services.audit_service import query_activity_audit_logs, record_event
from app.services.auth_service import get_current_user

router = APIRouter()


@router.get("/", response_model=PaginatedActivityAuditResponse)
def list_activities(
    request: Request,
    scope: str = Query("mine", pattern="^(mine|all)$"),
    search: Optional[str] = Query(None, max_length=120),
    activity_type: Optional[str] = Query(None, max_length=50),
    category: Optional[str] = Query(None, max_length=32),
    status_filter: Optional[str] = Query(None, alias="status", max_length=20),
    user_id: Optional[str] = Query(None, max_length=64),
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Activity Monitoring endpoint (Milestone 3 – Task 1).
    - Normal users & Guests can only monitor their own activity history (`scope=mine`).
    - Administrators can monitor system-wide activity (`scope=all`) and filter by any user_id.
    """
    is_admin = (current_user.role or "").lower() == "admin"

    if scope == "all" and not is_admin:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Non-admin user attempted to access system-wide activity monitor",
            user=current_user,
            resource="/api/v1/activities?scope=all",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only administrators can monitor system-wide user activities.",
        )

    if user_id and user_id != current_user.id and not is_admin:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="User attempted IDOR access to another user's activity history",
            user=current_user,
            resource=f"/api/v1/activities?user_id={user_id}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: you cannot view another user's private activity history.",
        )

    effective_user_id = (user_id if (is_admin and user_id) else None) if (scope == "all" and is_admin) else current_user.id
    effective_scope = "all" if (scope == "all" and is_admin) else "mine"

    return query_activity_audit_logs(
        db,
        scoped_user_id=effective_user_id,
        scope_label=effective_scope,
        search=search,
        action=activity_type,
        category=category,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )


@router.delete("/{activity_id}")
@router.patch("/{activity_id}")
@router.put("/{activity_id}")
def prevent_activity_tampering(
    activity_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Prevents modification or deletion of monitored activity logs."""
    record_event(
        db,
        action="UNAUTHORIZED_ACCESS",
        details=f"Blocked attempt to modify/delete activity record '{activity_id}'",
        user=current_user,
        resource=request.url.path,
        status="DENIED",
        activity_category="SECURITY",
        request=request,
        isolated=True,
    )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Activity monitoring records are immutable and cannot be modified or deleted.",
    )
