import os
import hashlib
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form, status, Query, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.core.config import settings
from app.core.database import get_db
from app.core.mongodb import log_mongo_event
from app.core.redis_client import get_redis_client, delete_cache
from app.models.file import File
from app.models.folder import Folder
from app.models.user import User
from app.models.permission import FilePermission
from app.models.audit import AuditLog
from app.schemas.file_schema import (
    FileResponse,
    FileShareRequest,
    FileShareResponse,
    FileUpdate,
    FilePermissionSummary,
    SharedWithMeItem,
    FileIntegrityResponse,
    PresignedUrlResponse,
)
from app.services.auth_service import get_current_user, require_not_guest
from app.services.storage_service import (
    get_storage_provider,
    resolve_storage_provider,
    S3StorageProvider,
    StorageProvider,
    active_encryption_algorithm,
)

router = APIRouter()


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _increment_download_counter(file_id: str) -> None:
    try:
        r = get_redis_client()
        if r is not None:
            r.incr(f"file_downloads:{file_id}")
    except Exception:
        pass


def _resolve_file_storage(file: File, default_storage: StorageProvider) -> StorageProvider:
    file_provider = getattr(file, "storage_provider", "local") or "local"
    if getattr(default_storage, "provider_name", "local") == file_provider:
        return default_storage
    return resolve_storage_provider(file_provider)


def _get_authorized_file_or_404(
    db: Session,
    file_id: str,
    current_user: User,
    require_owner: bool = False,
    require_editor: bool = False,
) -> tuple[File, bool]:
    """
    Validate file access permissions cleanly:
    - Owner always has access (is_owner=True).
    - Recipients with active non-revoked, non-expired FilePermission have viewer or editor access.
    """
    file = db.query(File).filter(File.id == file_id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    if file.owner_id == current_user.id:
        return file, True

    if require_owner:
        raise HTTPException(status_code=403, detail="Only the file owner can perform this action")

    now = datetime.now(timezone.utc)
    perms = (
        db.query(FilePermission)
        .filter(
            FilePermission.file_id == file_id,
            FilePermission.is_revoked == False,
            or_(
                FilePermission.shared_with_user_id == current_user.id,
                FilePermission.shared_with_email == current_user.email.lower(),
            ),
        )
        .all()
    )
    for perm in perms:
        if perm.expires_at and now > _to_utc(perm.expires_at):
            continue
        if require_editor and perm.access_level != "editor":
            continue
        return file, False

    raise HTTPException(status_code=404, detail="File not found")


def get_unique_filename(db: Session, owner_id: str, folder_id: Optional[str], original_name: str) -> str:
    """
    Handles duplicate filenames in the same folder by appending a version suffix e.g. 'report (1).pdf'.
    """
    base, ext = os.path.splitext(original_name)
    candidate = original_name
    counter = 1

    while True:
        existing = db.query(File).filter(
            File.owner_id == owner_id,
            File.folder_id == folder_id,
            File.original_name == candidate,
            File.is_trashed == False
        ).first()
        if not existing:
            return candidate
        candidate = f"{base} ({counter}){ext}"
        counter += 1


@router.post("/upload", response_model=FileResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    file: UploadFile = FastAPIFile(...),
    folder_id: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """
    Secure file upload workflow:
    1. Validates folder ownership if folder_id is supplied.
    2. Validates file extension against allowed formats list.
    3. Handles duplicate filenames in folder hierarchy.
    4. Computes plaintext SHA-256 hash and encrypts with AES-256-GCM at rest.
    5. Checks user storage quota.
    6. Records metadata in relational DB and logs to MongoDB.
    """
    raw_filename = os.path.basename(file.filename or "unnamed_file") or "unnamed_file"
    _, ext = os.path.splitext(raw_filename)
    ext_lower = ext.lower()

    if ext_lower not in settings.ALLOWED_EXTENSIONS:
        log_mongo_event("security_audit_events", {
            "action": "UPLOAD_BLOCKED_UNSUPPORTED_TYPE",
            "user_id": current_user.id,
            "filename": raw_filename,
            "extension": ext_lower
        })
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext_lower}'. Allowed formats include: documents, images, media, code, and archives."
        )

    if folder_id:
        folder = db.query(Folder).filter(Folder.id == folder_id, Folder.owner_id == current_user.id).first()
        if not folder:
            raise HTTPException(status_code=404, detail="Selected folder not found")

    clean_original_name = get_unique_filename(db, current_user.id, folder_id, raw_filename)
    stored_filename, storage_path, file_size, file_hash = storage.save_file(file)

    if (current_user.storage_used_bytes + file_size) > current_user.storage_quota_bytes:
        storage.delete_file(stored_filename)
        log_mongo_event("security_audit_events", {
            "action": "UPLOAD_BLOCKED_QUOTA_EXCEEDED",
            "user_id": current_user.id,
            "attempted_size_bytes": file_size,
            "quota_bytes": current_user.storage_quota_bytes
        })
        raise HTTPException(
            status_code=400,
            detail=f"Storage quota exceeded. Available: {max(0, current_user.storage_quota_bytes - current_user.storage_used_bytes)} bytes."
        )

    mime_type = file.content_type
    if not mime_type or mime_type == "application/octet-stream":
        guessed_type, _ = mimetypes.guess_type(clean_original_name)
        mime_type = guessed_type or "application/octet-stream"

    algo = active_encryption_algorithm()
    provider_name = getattr(storage, "provider_name", "local")
    db_file = File(
        owner_id=current_user.id,
        folder_id=folder_id if folder_id else None,
        filename=stored_filename,
        original_name=clean_original_name,
        storage_path=storage_path,
        mime_type=mime_type,
        file_size_bytes=file_size,
        file_hash=file_hash,
        is_encrypted=settings.ENCRYPTION_ENABLED,
        encryption_algorithm=algo,
        storage_provider=provider_name,
        is_starred=False,
        is_trashed=False
    )
    db.add(db_file)

    current_user.storage_used_bytes += file_size
    db.add(current_user)

    audit = AuditLog(
        user_id=current_user.id,
        file_id=db_file.id,
        action="UPLOAD",
        details=f"Uploaded '{db_file.original_name}' ({file_size} B, {algo}, {provider_name}, SHA256: {file_hash[:12]}...)"
    )
    db.add(audit)
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        storage.delete_file(stored_filename)
        raise HTTPException(
            status_code=500,
            detail="Failed to persist uploaded file metadata; storage object was cleaned up.",
        ) from exc
    db.refresh(db_file)
    delete_cache(f"dashboard_stats:{current_user.id}")

    log_mongo_event("file_activity_logs", {
        "action": "UPLOAD",
        "file_id": db_file.id,
        "owner_id": current_user.id,
        "filename": db_file.original_name,
        "size_bytes": file_size,
        "file_hash_sha256": file_hash,
        "encryption_algorithm": algo,
        "mime_type": mime_type,
        "folder_id": folder_id
    })

    return db_file


@router.get("/", response_model=List[FileResponse])
def list_files(
    folder_id: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
    is_starred: Optional[bool] = None,
    is_trashed: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve list of files with filtering by folder, category, search, and trash status."""
    query = db.query(File).filter(File.owner_id == current_user.id, File.is_trashed == is_trashed)

    if folder_id is not None:
        if folder_id == "root":
            query = query.filter(File.folder_id == None)
        else:
            query = query.filter(File.folder_id == folder_id)

    if is_starred is not None:
        query = query.filter(File.is_starred == is_starred)

    if search:
        query = query.filter(File.original_name.ilike(f"%{search}%"))

    if category:
        cat = category.lower()
        if cat == "documents":
            query = query.filter(or_(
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
            ))
        elif cat == "images":
            query = query.filter(File.mime_type.ilike("image/%"))
        elif cat == "media":
            query = query.filter(or_(File.mime_type.ilike("audio/%"), File.mime_type.ilike("video/%")))
        elif cat == "archives":
            query = query.filter(or_(
                File.mime_type.ilike("%zip%"),
                File.mime_type.ilike("%tar%"),
                File.mime_type.ilike("%rar%"),
                File.original_name.ilike("%.zip"),
                File.original_name.ilike("%.tar%"),
                File.original_name.ilike("%.gz")
            ))
        elif cat == "code":
            query = query.filter(or_(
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
            ))

    return query.order_by(File.created_at.desc()).all()


@router.get("/shared-with-me", response_model=List[SharedWithMeItem])
def list_shared_with_me(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve active, non-expired, non-revoked files shared directly with this user."""
    now = datetime.now(timezone.utc)
    rows = (
        db.query(FilePermission, File, User)
        .join(File, FilePermission.file_id == File.id)
        .join(User, File.owner_id == User.id)
        .filter(
            FilePermission.is_revoked == False,
            File.is_trashed == False,
            or_(
                FilePermission.shared_with_user_id == current_user.id,
                FilePermission.shared_with_email == current_user.email.lower(),
            ),
        )
        .order_by(FilePermission.created_at.desc())
        .all()
    )

    items = []
    for perm, file_obj, owner in rows:
        if perm.expires_at and now > _to_utc(perm.expires_at):
            continue
        items.append(
            SharedWithMeItem(
                permission_id=perm.id,
                share_token=perm.share_token,
                access_level=perm.access_level,
                expires_at=perm.expires_at,
                shared_by_name=owner.full_name,
                shared_by_email=owner.email,
                file=file_obj,
            )
        )
    return items


@router.get("/shared/{share_token}")
def access_shared_file(
    share_token: str,
    download: bool = Query(False),
    db: Session = Depends(get_db),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Public access endpoint to inspect metadata or download a shared file (decrypts on the fly)."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Shared link is invalid or expired")

    if permission.is_revoked:
        raise HTTPException(status_code=410, detail="This shared link has been revoked by the owner")

    if permission.expires_at and datetime.now(timezone.utc) > _to_utc(permission.expires_at):
        raise HTTPException(status_code=410, detail="This shared link has expired")

    file = db.query(File).filter(File.id == permission.file_id).first()
    if not file or file.is_trashed:
        raise HTTPException(status_code=404, detail="The shared file no longer exists")

    if download:
        active_storage = _resolve_file_storage(file, storage)
        plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)
        if file.file_hash:
            computed = hashlib.sha256(plaintext).hexdigest()
            if computed != file.file_hash:
                raise HTTPException(status_code=500, detail="File integrity verification failed")

        _increment_download_counter(file.id)
        log_mongo_event("file_activity_logs", {
            "action": "SHARED_DOWNLOAD",
            "file_id": file.id,
            "share_token": share_token
        })
        safe_name = os.path.basename(file.original_name).replace('"', "")
        return Response(
            content=plaintext,
            media_type=file.mime_type,
            headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
        )

    owner = db.query(User).filter(User.id == file.owner_id).first()
    return {
        "file_name": file.original_name,
        "mime_type": file.mime_type,
        "file_size_bytes": file.file_size_bytes,
        "file_hash": file.file_hash,
        "is_encrypted": file.is_encrypted,
        "encryption_algorithm": file.encryption_algorithm,
        "access_level": permission.access_level,
        "expires_at": permission.expires_at.isoformat() if permission.expires_at else None,
        "shared_by": owner.full_name if owner else "TrustShare User",
        "download_url": f"/api/v1/files/shared/{share_token}?download=true"
    }


@router.delete("/shares/{permission_id}")
def revoke_share_permission(
    permission_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Revoke an active share link so recipients can no longer access it."""
    permission = db.query(FilePermission).filter(FilePermission.id == permission_id).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Share permission not found")

    file = db.query(File).filter(File.id == permission.file_id).first()
    if not file or (file.owner_id != current_user.id and current_user.role.lower() != "admin"):
        raise HTTPException(status_code=403, detail="Not authorized to revoke this share link")

    permission.is_revoked = True
    db.add(permission)
    db.add(
        AuditLog(
            user_id=current_user.id,
            file_id=file.id,
            action="SHARE_REVOKE",
            details=f"Revoked share link for '{file.original_name}'",
        )
    )
    db.commit()

    log_mongo_event(
        "security_audit_events",
        {
            "action": "SHARE_REVOKE",
            "file_id": file.id,
            "permission_id": permission.id,
            "user_id": current_user.id,
        },
    )
    return {"message": "Share link revoked successfully"}


@router.get("/{file_id}", response_model=FileResponse)
def get_file_details(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve detailed metadata for a specific file."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user)
    return file


@router.get("/{file_id}/download")
def download_file(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Decrypt (if AES-256 encrypted), verify SHA-256 integrity, and stream file download."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user)
    active_storage = _resolve_file_storage(file, storage)
    plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)

    if file.file_hash:
        computed_hash = hashlib.sha256(plaintext).hexdigest()
        if computed_hash != file.file_hash:
            log_mongo_event(
                "security_audit_events",
                {
                    "action": "INTEGRITY_MISMATCH_DOWNLOAD_BLOCKED",
                    "file_id": file.id,
                    "user_id": current_user.id,
                },
            )
            raise HTTPException(
                status_code=500,
                detail="File integrity verification failed: checksum mismatch detected.",
            )

    _increment_download_counter(file.id)

    audit = AuditLog(
        user_id=current_user.id,
        file_id=file.id,
        action="DOWNLOAD",
        details=f"Downloaded '{file.original_name}'"
    )
    db.add(audit)
    db.commit()

    log_mongo_event("file_activity_logs", {
        "action": "DOWNLOAD",
        "file_id": file.id,
        "owner_id": current_user.id,
        "filename": file.original_name,
        "size_bytes": file.file_size_bytes
    })

    safe_name = os.path.basename(file.original_name).replace('"', "")
    return Response(
        content=plaintext,
        media_type=file.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@router.post("/{file_id}/verify", response_model=FileIntegrityResponse)
def verify_file_integrity(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider),
):
    """Verify stored AES-256-GCM authentication tag and SHA-256 digest without downloading."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user)
    file_provider = getattr(file, "storage_provider", "local") or "local"
    active_storage = _resolve_file_storage(file, storage)
    plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)
    computed_hash = hashlib.sha256(plaintext).hexdigest()
    integrity_ok = (file.file_hash == computed_hash) if file.file_hash else True

    db.add(
        AuditLog(
            user_id=current_user.id,
            file_id=file.id,
            action="INTEGRITY_VERIFY",
            details=f"Integrity check {'PASSED' if integrity_ok else 'FAILED'} for '{file.original_name}'",
        )
    )
    db.commit()

    return FileIntegrityResponse(
        file_id=file.id,
        original_name=file.original_name,
        is_encrypted=file.is_encrypted,
        encryption_algorithm=file.encryption_algorithm,
        storage_provider=file_provider,
        stored_hash=file.file_hash,
        computed_hash=computed_hash,
        integrity_verified=integrity_ok,
        encryption_verified=True if file.is_encrypted else False,
        verified_at=datetime.now(timezone.utc),
    )


@router.get("/{file_id}/presigned-url", response_model=PresignedUrlResponse)
def get_file_presigned_download_url(
    file_id: str,
    expires_in_seconds: Optional[int] = Query(None, ge=30, le=3600),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider),
):
    """Generate a time-limited private AWS S3 presigned URL for an S3-backed file."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user)
    file_provider = getattr(file, "storage_provider", "local") or "local"
    if file_provider != "s3":
        raise HTTPException(
            status_code=400,
            detail="Presigned S3 URLs are only available for files stored in AWS S3 ('s3'). Use /download for local files.",
        )

    target_storage = (
        storage
        if isinstance(storage, S3StorageProvider) or hasattr(storage, "generate_presigned_download_url")
        else resolve_storage_provider("s3")
    )
    ttl = expires_in_seconds or settings.AWS_S3_PRESIGNED_EXPIRY_SECONDS
    url = target_storage.generate_presigned_download_url(
        file.filename,
        expires_in_seconds=ttl,
        download_filename=file.original_name,
    )

    db.add(
        AuditLog(
            user_id=current_user.id,
            file_id=file.id,
            action="S3_PRESIGNED_URL",
            details=f"Generated {ttl}s AWS S3 presigned URL for '{file.original_name}'",
        )
    )
    db.commit()
    log_mongo_event(
        "file_activity_logs",
        {
            "action": "S3_PRESIGNED_URL",
            "file_id": file.id,
            "user_id": current_user.id,
            "expires_in_seconds": ttl,
        },
    )

    return PresignedUrlResponse(
        file_id=file.id,
        original_name=file.original_name,
        storage_provider=file_provider,
        presigned_url=url,
        expires_in_seconds=ttl,
        encrypted_object=bool(file.is_encrypted),
        encryption_algorithm=file.encryption_algorithm,
    )


@router.patch("/{file_id}", response_model=FileResponse)
def update_file(
    file_id: str,
    file_in: FileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Update file attributes (rename, move folder, star, trash/restore)."""
    wants_folder_or_trash = (file_in.folder_id is not None) or (file_in.is_trashed is not None) or (file_in.is_starred is not None)
    file, is_owner = _get_authorized_file_or_404(
        db,
        file_id,
        current_user,
        require_owner=wants_folder_or_trash,
        require_editor=True,
    )

    if file_in.original_name is not None:
        cleaned_name = os.path.basename(file_in.original_name.strip())
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="File name cannot be empty")
        file.original_name = cleaned_name
    if file_in.folder_id is not None and is_owner:
        if file_in.folder_id == "":
            file.folder_id = None
        else:
            folder = db.query(Folder).filter(Folder.id == file_in.folder_id, Folder.owner_id == current_user.id).first()
            if not folder:
                raise HTTPException(status_code=404, detail="Destination folder not found")
            file.folder_id = folder.id
    if file_in.is_starred is not None and is_owner:
        file.is_starred = file_in.is_starred
    if file_in.is_trashed is not None and is_owner:
        file.is_trashed = file_in.is_trashed

    db.add(file)
    db.commit()
    db.refresh(file)

    log_mongo_event("file_activity_logs", {
        "action": "UPDATE",
        "file_id": file.id,
        "owner_id": current_user.id,
        "filename": file.original_name
    })

    return file


@router.delete("/{file_id}")
def delete_file(
    file_id: str,
    permanent: bool = Query(False, description="Permanent deletion from disk and release of quota"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Move file to trash or permanently delete it."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True)

    if not permanent and not file.is_trashed:
        file.is_trashed = True
        db.add(file)
        db.commit()
        delete_cache(f"dashboard_stats:{current_user.id}")

        log_mongo_event("file_activity_logs", {
            "action": "SOFT_DELETE",
            "file_id": file.id,
            "owner_id": current_user.id,
            "filename": file.original_name
        })
        return {"message": f"'{file.original_name}' moved to trash"}

    active_storage = _resolve_file_storage(file, storage)
    active_storage.delete_file(file.filename)
    current_user.storage_used_bytes = max(0, current_user.storage_used_bytes - file.file_size_bytes)
    db.add(current_user)
    
    audit = AuditLog(
        user_id=current_user.id,
        action="DELETE",
        details=f"Permanently deleted file '{file.original_name}'"
    )
    db.add(audit)
    db.delete(file)
    db.commit()
    delete_cache(f"dashboard_stats:{current_user.id}")

    log_mongo_event("file_activity_logs", {
        "action": "PERMANENT_DELETE",
        "file_id": file.id,
        "owner_id": current_user.id,
        "filename": file.original_name,
        "freed_bytes": file.file_size_bytes
    })

    return {"message": f"'{file.original_name}' permanently deleted and storage quota freed"}


@router.get("/{file_id}/shares", response_model=List[FilePermissionSummary])
def list_file_shares(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all share links and user permissions generated for a file owned by current user."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True)
    perms = (
        db.query(FilePermission)
        .filter(FilePermission.file_id == file.id)
        .order_by(FilePermission.created_at.desc())
        .all()
    )
    base_url = str(request.base_url).rstrip("/")
    return [
        FilePermissionSummary(
            id=p.id,
            file_id=p.file_id,
            access_level=p.access_level,
            share_token=p.share_token,
            share_url=f"{base_url}/api/v1/files/shared/{p.share_token}",
            shared_with_email=p.shared_with_email,
            expires_at=p.expires_at,
            is_revoked=p.is_revoked,
            created_at=p.created_at,
        )
        for p in perms
    ]


@router.post("/{file_id}/share", response_model=FileShareResponse)
def share_file(
    file_id: str,
    share_in: FileShareRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Generate a secure, expiring share link token (optionally targeted to a user email)."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True)

    normalized_access = (share_in.access_level or "viewer").lower().strip()
    if normalized_access not in ("viewer", "editor"):
        raise HTTPException(status_code=400, detail="access_level must be 'viewer' or 'editor'")

    target_email = share_in.shared_with_email.lower().strip() if share_in.shared_with_email else None
    target_user_id = None
    if target_email:
        target_user = db.query(User).filter(User.email == target_email).first()
        if target_user:
            target_user_id = target_user.id

    share_token = uuid.uuid4().hex
    expires_at = None
    if share_in.expires_in_hours:
        expires_at = datetime.now(timezone.utc) + timedelta(hours=share_in.expires_in_hours)

    permission = FilePermission(
        file_id=file.id,
        shared_with_user_id=target_user_id,
        shared_with_email=target_email,
        created_by_user_id=current_user.id,
        access_level=normalized_access,
        share_token=share_token,
        expires_at=expires_at,
        is_revoked=False,
    )
    db.add(permission)

    target_desc = f" -> {target_email}" if target_email else ""
    audit = AuditLog(
        user_id=current_user.id,
        file_id=file.id,
        action="SHARE",
        details=f"Shared '{file.original_name}' ({normalized_access}{target_desc})"
    )
    db.add(audit)
    db.commit()
    db.refresh(permission)

    log_mongo_event("file_activity_logs", {
        "action": "SHARE",
        "file_id": file.id,
        "owner_id": current_user.id,
        "shared_with_email": target_email,
        "access_level": normalized_access,
        "share_token": share_token,
        "expires_at": expires_at.isoformat() if expires_at else None
    })

    base_url = str(request.base_url).rstrip("/")
    share_url = f"{base_url}/api/v1/files/shared/{share_token}"

    return FileShareResponse(
        permission_id=permission.id,
        share_token=share_token,
        share_url=share_url,
        access_level=normalized_access,
        shared_with_email=target_email,
        expires_at=expires_at,
        is_revoked=False,
        file=file
    )
