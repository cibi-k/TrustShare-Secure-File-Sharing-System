from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.user import User
from app.services.analytics_service import build_storage_analytics
from app.services.auth_service import require_admin

router = APIRouter()


@router.get("/storage")
def get_storage_analytics(
    date_from: Optional[str] = Query(None, max_length=40),
    date_to: Optional[str] = Query(None, max_length=40),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """
    Admin-only endpoint: Storage Analytics & Usage Monitoring Dashboard (Milestone 3 – Task V).
    Combines PostgreSQL user/file/trend analytics with live AWS S3 bucket object/size inspection.
    """
    return build_storage_analytics(db, date_from=date_from, date_to=date_to)
