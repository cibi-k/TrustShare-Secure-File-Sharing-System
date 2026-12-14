from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.schemas.audit_schema import PaginatedActivityAuditResponse
from app.services.audit_service import query_activity_audit_logs, record_event
from app.services.auth_service import get_current_user, require_admin

router = APIRouter()


@router.get("/", response_model=PaginatedActivityAuditResponse)
def list_audit_logs_admin(
    search: Optional[str] = Query(None, max_length=120),
    event_type: Optional[str] = Query(None, max_length=50),
    category: Optional[str] = Query(None, max_length=32),
    status_filter: Optional[str] = Query(None, alias="status", max_length=20),
    user_id: Optional[str] = Query(None, max_length=64),
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Admin-Only Audit Logs Workflow endpoint (Milestone 3 – Task 2).
    Supports event_type, status, user_id, date range, search, and pagination.
    """
    return query_activity_audit_logs(
        db,
        scoped_user_id=user_id,
        scope_label="all",
        search=search,
        action=event_type,
        category=category,
        status=status_filter,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )


@router.delete("/")
@router.delete("/{log_id}")
@router.patch("/{log_id}")
@router.put("/{log_id}")
def prevent_audit_log_modification(
    request: Request,
    log_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Enforces audit log immutability: users and admins cannot alter or erase audit records."""
    record_event(
        db,
        action="UNAUTHORIZED_ACCESS",
        details=f"Blocked attempt to alter/delete audit log record ({log_id or 'collection'})",
        user=current_user,
        resource=request.url.path,
        status="DENIED",
        activity_category="SECURITY",
        request=request,
        isolated=True,
    )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Audit logs are immutable append-only security records and cannot be modified or deleted.",
    )
