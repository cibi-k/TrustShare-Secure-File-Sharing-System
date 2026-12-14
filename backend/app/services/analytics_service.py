"""
Storage Analytics & Usage Monitoring Service (Milestone 3 – Task V).

Computes storage capacity, quota utilization, category distribution, user-wise storage usage,
largest files, and upload/download time trends from PostgreSQL `users`, `files`, and `audit_logs`.
Also inspects live AWS S3 bucket object count/byte usage via `S3StorageProvider` while clearly
separating PostgreSQL metadata estimates from live AWS S3 object measurements.
"""

from collections import defaultdict
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.audit import AuditLog
from app.models.file import File
from app.models.user import User
from app.services.audit_service import _parse_date_bound
from app.services.storage_service import get_s3_storage_provider


def _categorize_file(mime_type: str, original_name: str) -> str:
    m = (mime_type or "").lower()
    n = (original_name or "").lower()
    if any(k in m for k in ("pdf", "word", "document", "sheet", "presentation", "text")) or n.endswith(
        (".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv")
    ):
        return "documents"
    if m.startswith("image/") or n.endswith((".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp")):
        return "images"
    if m.startswith("audio/") or m.startswith("video/") or n.endswith((".mp3", ".wav", ".mp4", ".mov", ".mkv")):
        return "media"
    if any(k in m for k in ("zip", "tar", "rar")) or n.endswith((".zip", ".tar", ".gz", ".7z", ".rar")):
        return "archives"
    if any(k in m for k in ("javascript", "json", "python", "html")) or n.endswith(
        (".py", ".js", ".ts", ".json", ".html", ".css", ".xml")
    ):
        return "code"
    return "other"


def _fetch_live_s3_bucket_metrics() -> Dict[str, Any]:
    """
    Queries live AWS S3 bucket object count and encrypted byte total using active S3 profile/credentials.
    Never fabricates metrics or exposes AWS credentials.
    """
    base_info: Dict[str, Any] = {
        "source": "aws_s3_live_bucket_scan",
        "configured": settings.is_s3_configured,
        "status": "not_configured",
        "bucket": settings.AWS_S3_BUCKET_NAME or None,
        "region": settings.AWS_REGION,
        "prefix": settings.AWS_S3_PREFIX,
        "auth_mode": "aws_profile" if settings.AWS_PROFILE.strip() else ("env_credentials" if settings.AWS_ACCESS_KEY_ID.strip() else "unconfigured"),
        "live_object_count": None,
        "live_encrypted_bytes": None,
        "note": "Encrypted S3 objects include TSENC1 header + GCM auth tag envelope overhead (+44 bytes per object).",
    }
    if not settings.is_s3_configured:
        return base_info

    try:
        provider = get_s3_storage_provider()
        client = provider._get_client()
        paginator = client.get_paginator("list_objects_v2")
        page_kwargs: Dict[str, Any] = {"Bucket": provider.bucket_name}
        if provider.prefix:
            page_kwargs["Prefix"] = f"{provider.prefix}/"

        object_count = 0
        encrypted_bytes = 0
        for page in paginator.paginate(**page_kwargs):
            for obj in page.get("Contents", []):
                object_count += 1
                encrypted_bytes += int(obj.get("Size", 0))

        base_info["status"] = "connected"
        base_info["live_object_count"] = object_count
        base_info["live_encrypted_bytes"] = encrypted_bytes
        return base_info
    except Exception as exc:
        base_info["status"] = "unavailable"
        base_info["error"] = str(exc)
        return base_info


def build_storage_analytics(
    db: Session,
    *,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Dict[str, Any]:
    users = db.query(User).order_by(User.storage_used_bytes.desc()).all()
    active_files = db.query(File, User).join(User, File.owner_id == User.id).filter(File.is_trashed == False).all()
    trashed_count = db.query(File).filter(File.is_trashed == True).count()

    total_capacity_bytes = sum(int(u.storage_quota_bytes or 0) for u in users)
    total_used_bytes = sum(int(u.storage_used_bytes or 0) for u in users)
    available_bytes = max(0, total_capacity_bytes - total_used_bytes)
    utilization_percentage = round((total_used_bytes / total_capacity_bytes) * 100, 2) if total_capacity_bytes > 0 else 0.0

    # Active files per user and category breakdown (from PostgreSQL File metadata)
    file_counts_by_user: Dict[str, int] = defaultdict(int)
    file_bytes_by_user: Dict[str, int] = defaultdict(int)
    category_stats: Dict[str, Dict[str, int]] = {
        cat: {"count": 0, "bytes": 0}
        for cat in ("documents", "images", "media", "archives", "code", "other")
    }
    provider_breakdown: Dict[str, Dict[str, int]] = defaultdict(lambda: {"count": 0, "bytes": 0})
    largest_files: List[Dict[str, Any]] = []

    for f_obj, owner in active_files:
        size_b = int(f_obj.file_size_bytes or 0)
        file_counts_by_user[f_obj.owner_id] += 1
        file_bytes_by_user[f_obj.owner_id] += size_b

        cat = _categorize_file(f_obj.mime_type, f_obj.original_name)
        category_stats[cat]["count"] += 1
        category_stats[cat]["bytes"] += size_b

        prov = getattr(f_obj, "storage_provider", "local") or "local"
        provider_breakdown[prov]["count"] += 1
        provider_breakdown[prov]["bytes"] += size_b

        largest_files.append(
            {
                "id": f_obj.id,
                "original_name": f_obj.original_name,
                "owner_email": owner.email,
                "owner_name": owner.full_name,
                "mime_type": f_obj.mime_type,
                "category": cat,
                "file_size_bytes": size_b,
                "storage_provider": prov,
                "is_encrypted": bool(f_obj.is_encrypted),
                "encryption_algorithm": f_obj.encryption_algorithm,
                "created_at": f_obj.created_at.isoformat() if f_obj.created_at else None,
            }
        )

    largest_files.sort(key=lambda x: x["file_size_bytes"], reverse=True)

    user_usage = []
    for u in users:
        quota_b = int(u.storage_quota_bytes or settings.DEFAULT_STORAGE_QUOTA_BYTES)
        used_b = int(u.storage_used_bytes or 0)
        pct = round((used_b / quota_b) * 100, 2) if quota_b > 0 else 0.0
        user_usage.append(
            {
                "user_id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "used_bytes": used_b,
                "active_file_bytes": file_bytes_by_user.get(u.id, 0),
                "quota_bytes": quota_b,
                "used_percentage": min(100.0, pct),
                "file_count": file_counts_by_user.get(u.id, 0),
            }
        )

    # Upload & download trends over time from PostgreSQL audit_logs
    trend_q = db.query(AuditLog.action, AuditLog.created_at).filter(
        AuditLog.action.in_(["FILE_UPLOADED", "UPLOAD", "FILE_DOWNLOADED", "DOWNLOAD", "SHARED_DOWNLOAD"])
    )
    dt_from = _parse_date_bound(date_from, end_of_day=False)
    if dt_from is not None:
        trend_q = trend_q.filter(AuditLog.created_at >= dt_from)
    dt_to = _parse_date_bound(date_to, end_of_day=True)
    if dt_to is not None:
        trend_q = trend_q.filter(AuditLog.created_at <= dt_to)

    trend_map: Dict[str, Dict[str, int]] = defaultdict(lambda: {"uploads": 0, "downloads": 0})
    for act, ts in trend_q.order_by(AuditLog.created_at.asc()).all():
        day = ts.astimezone(timezone.utc).strftime("%Y-%m-%d") if ts and ts.tzinfo else (ts.strftime("%Y-%m-%d") if ts else "unknown")
        if act in ("FILE_UPLOADED", "UPLOAD"):
            trend_map[day]["uploads"] += 1
        else:
            trend_map[day]["downloads"] += 1

    upload_download_trends = [{"date": d, **trend_map[d]} for d in sorted(trend_map.keys())]

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "database_estimated_summary": {
            "source": "postgresql_metadata_estimate",
            "total_capacity_bytes": total_capacity_bytes,
            "total_used_bytes": total_used_bytes,
            "available_bytes": available_bytes,
            "utilization_percentage": utilization_percentage,
            "total_stored_files": len(active_files),
            "trashed_files_count": trashed_count,
            "total_users": len(users),
        },
        "storage_by_category": [
            {"category": cat, "count": vals["count"], "bytes": vals["bytes"]}
            for cat, vals in category_stats.items()
        ],
        "storage_by_provider": dict(provider_breakdown),
        "storage_by_user": user_usage,
        "largest_files": largest_files[:10],
        "upload_download_trends": upload_download_trends,
        "aws_s3_info": _fetch_live_s3_bucket_metrics(),
    }
