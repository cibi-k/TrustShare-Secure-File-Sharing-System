from typing import Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.services.auth_service import require_admin
from app.services.report_service import (
    build_file_activity_report,
    build_security_report,
    export_file_activity_csv,
    export_security_csv,
)

router = APIRouter()


@router.get("/file-activity")
def get_file_activity_report(
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    user_id: Optional[str] = Query(None, max_length=64),
    event_type: Optional[str] = Query(None, max_length=50),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Generate File Activity report from PostgreSQL audit records."""
    return build_file_activity_report(
        db,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/file-activity/export")
def download_file_activity_report_csv(
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    user_id: Optional[str] = Query(None, max_length=64),
    event_type: Optional[str] = Query(None, max_length=50),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Export File Activity report as genuine CSV download."""
    report = build_file_activity_report(
        db,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
    )
    csv_body = export_file_activity_csv(report)
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="trustshare_file_activity_report.csv"'},
    )


@router.get("/security")
def get_security_report(
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    user_id: Optional[str] = Query(None, max_length=64),
    event_type: Optional[str] = Query(None, max_length=50),
    severity: Optional[str] = Query(None, max_length=20),
    search: Optional[str] = Query(None, max_length=120),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Generate Security report from PostgreSQL audit & security event records."""
    return build_security_report(
        db,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
        severity=severity,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/security/export")
def download_security_report_csv(
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    user_id: Optional[str] = Query(None, max_length=64),
    event_type: Optional[str] = Query(None, max_length=50),
    severity: Optional[str] = Query(None, max_length=20),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Export Security report as genuine CSV download."""
    report = build_security_report(
        db,
        date_from=date_from,
        date_to=date_to,
        user_id=user_id,
        event_type=event_type,
        severity=severity,
    )
    csv_body = export_security_csv(report)
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="trustshare_security_report.csv"'},
    )
