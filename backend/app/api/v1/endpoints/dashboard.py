from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session
from sqlalchemy import or_
from datetime import datetime, timezone
from typing import Optional
from app.core.config import settings
from app.core.database import get_db, check_relational_connection
from app.core.mongodb import check_mongodb_connection
from app.core.redis_client import check_redis_connection, get_json_cache, set_json_cache
from app.models.file import File
from app.models.folder import Folder
from app.models.permission import FilePermission
from app.models.user import User
from app.models.audit import AuditLog
from app.services.auth_service import get_current_user
from app.services.organization_service import require_org_membership

router = APIRouter()

@router.get("/stats")
def get_dashboard_stats(
    request: Request = None,
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    organization_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Computes all analytical metrics required for the TrustShare Dashboard:
    - Total active files
    - Storage usage vs quota
    - Breakdown by category
    - Recent file records
    - User audit trail / recent activity
    - Multi-database connectivity status
    """
    # Database connectivity snapshot (always fresh)
    database_status = {
        "postgresql_relational": check_relational_connection().get("status"),
        "mongodb_document": check_mongodb_connection().get("status"),
        "redis_cache": check_redis_connection().get("status")
    }

    workspace_val = workspace if isinstance(workspace, str) else "personal"
    org_id_val = organization_id if isinstance(organization_id, str) and organization_id.strip() else None
    is_org_workspace = workspace_val == "organization" or bool(org_id_val)
    target_org = None
    if is_org_workspace:
        target_org, _ = require_org_membership(
            db,
            user=current_user,
            organization_id=org_id_val,
            request=request,
        )

    cache_key = (
        f"dashboard_stats:org:{target_org.id}:{current_user.id}"
        if target_org
        else f"dashboard_stats:{current_user.id}"
    )
    cached_analytics = get_json_cache(cache_key)
    if cached_analytics is not None:
        return {
            **cached_analytics,
            "database_status": database_status,
            "cache_hit": True,
        }

    # Active files query (organization workspace vs personal workspace)
    if target_org:
        active_files_q = db.query(File).filter(File.organization_id == target_org.id, File.is_trashed == False)
    else:
        active_files_q = db.query(File).filter(
            File.owner_id == current_user.id,
            File.organization_id.is_(None),
            File.is_trashed == False,
        )
    total_files = active_files_q.count()
    encrypted_files = active_files_q.filter(File.is_encrypted == True).count()

    # Shared with me count (active & non-revoked)
    now = datetime.now(timezone.utc)
    shared_candidates = (
        db.query(FilePermission)
        .join(File, FilePermission.file_id == File.id)
        .filter(
            FilePermission.is_revoked == False,
            File.is_trashed == False,
            or_(
                FilePermission.shared_with_user_id == current_user.id,
                FilePermission.shared_with_email == current_user.email.lower(),
            ),
        )
        .all()
    )
    shared_with_me_count = sum(
        1 for p in shared_candidates
        if not p.expires_at or (p.expires_at if p.expires_at.tzinfo else p.expires_at.replace(tzinfo=timezone.utc)) >= now
    )

    # Active share links created/owned by current user or current organization
    if target_org:
        active_owned_shares = (
            db.query(FilePermission)
            .join(File, FilePermission.file_id == File.id)
            .filter(
                FilePermission.is_revoked == False,
                File.is_trashed == False,
                File.organization_id == target_org.id,
            )
            .all()
        )
    else:
        active_owned_shares = (
            db.query(FilePermission)
            .join(File, FilePermission.file_id == File.id)
            .filter(
                FilePermission.is_revoked == False,
                File.is_trashed == False,
                or_(
                    FilePermission.created_by_user_id == current_user.id,
                    File.owner_id == current_user.id,
                ),
            )
            .all()
        )
    active_share_links_count = sum(
        1 for p in active_owned_shares
        if not p.expires_at or (p.expires_at if p.expires_at.tzinfo else p.expires_at.replace(tzinfo=timezone.utc)) >= now
    )

    # Category counts
    docs_count = active_files_q.filter(or_(
        File.mime_type.ilike("%pdf%"),
        File.mime_type.ilike("%word%"),
        File.mime_type.ilike("%document%"),
        File.mime_type.ilike("%sheet%"),
        File.mime_type.ilike("%presentation%"),
        File.mime_type.ilike("%text%"),
        File.original_name.ilike("%.doc%"),
        File.original_name.ilike("%.xls%"),
        File.original_name.ilike("%.ppt%"),
        File.original_name.ilike("%.txt")
    )).count()

    images_count = active_files_q.filter(File.mime_type.ilike("image/%")).count()
    media_count = active_files_q.filter(or_(File.mime_type.ilike("audio/%"), File.mime_type.ilike("video/%"))).count()
    archives_count = active_files_q.filter(or_(
        File.mime_type.ilike("%zip%"),
        File.mime_type.ilike("%tar%"),
        File.mime_type.ilike("%rar%"),
        File.original_name.ilike("%.zip"),
        File.original_name.ilike("%.tar%"),
        File.original_name.ilike("%.gz")
    )).count()
    code_count = active_files_q.filter(or_(
        File.mime_type.ilike("%javascript%"),
        File.mime_type.ilike("%json%"),
        File.mime_type.ilike("%python%"),
        File.mime_type.ilike("%html%"),
        File.original_name.ilike("%.py"),
        File.original_name.ilike("%.js"),
        File.original_name.ilike("%.ts"),
        File.original_name.ilike("%.json"),
        File.original_name.ilike("%.html"),
        File.original_name.ilike("%.css")
    )).count()

    other_count = max(0, total_files - (docs_count + images_count + media_count + archives_count + code_count))

    # Storage percentage calculation
    if target_org:
        quota = target_org.storage_quota_bytes or (5 * 1024 * 1024 * 1024)
        used = target_org.storage_used_bytes or 0
    else:
        quota = current_user.storage_quota_bytes or (1024 * 1024 * 1024)
        used = current_user.storage_used_bytes or 0
    used_percentage = min(100.0, round((used / quota) * 100, 2)) if quota > 0 else 0.0

    # Recent 6 files
    recent_files = active_files_q.order_by(File.created_at.desc()).limit(6).all()

    # Recent 8 audit activities
    recent_logs_q = db.query(AuditLog)
    if target_org:
        recent_logs_q = recent_logs_q.filter(AuditLog.organization_id == target_org.id)
    else:
        recent_logs_q = recent_logs_q.filter(AuditLog.user_id == current_user.id)
    recent_logs = recent_logs_q.order_by(AuditLog.created_at.desc()).limit(8).all()

    activities = [
        {
            "id": log.id,
            "action": log.action,
            "event_type": log.action,
            "status": getattr(log, "status", "SUCCESS"),
            "resource": getattr(log, "resource", None),
            "details": log.details,
            "timestamp": log.created_at.isoformat() if log.created_at else None
        }
        for log in recent_logs
    ]

    analytics_payload = {
        "user": {
            "full_name": current_user.full_name,
            "email": current_user.email,
            "role": current_user.role
        },
        "storage": {
            "used_bytes": used,
            "quota_bytes": quota,
            "used_percentage": used_percentage,
            "total_files": total_files,
            "encrypted_files": encrypted_files,
            "shared_with_me_count": shared_with_me_count,
            "active_share_links_count": active_share_links_count,
            "encryption_enabled": settings.ENCRYPTION_ENABLED,
        },
        "categories": {
            "documents": docs_count,
            "images": images_count,
            "media": media_count,
            "archives": archives_count,
            "code": code_count,
            "other": other_count
        },
        "recent_files": [
            {
                "id": f.id,
                "name": f.original_name,
                "size_bytes": f.file_size_bytes,
                "mime_type": f.mime_type,
                "is_starred": f.is_starred,
                "storage_provider": getattr(f, "storage_provider", "local"),
                "created_at": f.created_at.isoformat() if f.created_at else None
            }
            for f in recent_files
        ],
        "recent_activities": activities,
    }
    set_json_cache(cache_key, analytics_payload, expire_seconds=60)

    return {
        **analytics_payload,
        "database_status": database_status,
        "cache_hit": False,
    }
