import os
import hashlib
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form, status, Query, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import case, or_, update

from app.core.config import settings
from app.core.database import get_db
from app.core.redis_client import get_redis_client, delete_cache
from app.models.file import File
from app.models.folder import Folder
from app.models.user import User
from app.models.permission import FilePermission
from app.schemas.file_schema import (
    FileResponse,
    FileShareRequest,
    FileShareResponse,
    FilePermissionUpdate,
    FileUpdate,
    FilePermissionSummary,
    SharedWithMeItem,
    SharedByMeItem,
    FileIntegrityResponse,
    PresignedUrlResponse,
)
from app.services.audit_service import record_event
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


def _reserve_user_quota(db: Session, user_id: str, size_bytes: int) -> bool:
    """Atomically reserves storage quota prior to storage I/O without holding locks during S3 calls."""
    if size_bytes <= 0:
        return True
    res = db.execute(
        update(User)
        .where(User.id == user_id)
        .where((User.storage_used_bytes + size_bytes) <= User.storage_quota_bytes)
        .values(storage_used_bytes=User.storage_used_bytes + size_bytes)
    )
    db.commit()
    return getattr(res, "rowcount", 0) == 1


def _release_user_quota(db: Session, user_id: str, size_bytes: int, commit: bool = True) -> None:
    """Atomically compensates or frees user storage quota safely (never dropping below 0)."""
    if size_bytes <= 0:
        return
    db.execute(
        update(User)
        .where(User.id == user_id)
        .values(
            storage_used_bytes=case(
                (User.storage_used_bytes >= size_bytes, User.storage_used_bytes - size_bytes),
                else_=0,
            )
        )
    )
    if commit:
        db.commit()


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
    request: Optional[Request] = None,
) -> tuple[File, bool]:
    """
    Validate file access permissions cleanly:
    - Owner always has access (is_owner=True).
    - Recipients with active non-revoked, non-expired FilePermission have viewer or editor access.
    - Logs UNAUTHORIZED_ACCESS whenever a user attempts unauthorized access to an existing file.
    """
    file = db.query(File).filter(File.id == file_id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    if file.owner_id == current_user.id:
        return file, True

    if require_owner:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Non-owner attempted owner-only action on '{file.original_name}'",
            user=current_user,
            file_id=file.id,
            resource=file.original_name,
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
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

    record_event(
        db,
        action="UNAUTHORIZED_ACCESS",
        details=f"Unauthorized attempt to access private file '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="DENIED",
        activity_category="SECURITY",
        request=request,
        isolated=True,
    )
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
    request: Request,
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
    6. Records metadata & audit log in PostgreSQL.
    """
    raw_filename = os.path.basename(file.filename or "unnamed_file") or "unnamed_file"
    _, ext = os.path.splitext(raw_filename)
    ext_lower = ext.lower()

    if ext_lower not in settings.ALLOWED_EXTENSIONS:
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Blocked unsupported file upload '{raw_filename}' ({ext_lower or 'no ext'})",
            user=current_user,
            resource=raw_filename,
            status="FAILURE",
            activity_category="FILE",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext_lower}'. Allowed formats include: documents, images, media, code, and archives."
        )

    if folder_id:
        folder = db.query(Folder).filter(Folder.id == folder_id, Folder.owner_id == current_user.id).first()
        if not folder:
            raise HTTPException(status_code=404, detail="Selected folder not found")

    clean_original_name = get_unique_filename(db, current_user.id, folder_id, raw_filename)
    available_quota = max(0, current_user.storage_quota_bytes - current_user.storage_used_bytes)
    if available_quota <= 0:
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload blocked before storage write: quota exhausted for '{clean_original_name}'",
            user=current_user,
            resource=clean_original_name,
            status="FAILURE",
            activity_category="FILE",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=400,
            detail="Storage quota exceeded. Available: 0 bytes.",
        )

    try:
        stored_filename, _, payload, file_size, file_hash, mime_type = storage.prepare_upload(
            file, max_allowed_bytes=available_quota
        )
    except HTTPException as exc:
        if exc.status_code == 400 and "Storage quota exceeded" in str(exc.detail):
            record_event(
                db,
                action="FILE_UPLOADED",
                details=f"Upload blocked before storage write: quota exceeded for '{clean_original_name}'",
                user=current_user,
                resource=clean_original_name,
                status="FAILURE",
                activity_category="FILE",
                request=request,
                isolated=True,
            )
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Interrupted or invalid upload stream: {str(exc)}") from exc

    # Reserve quota atomically BEFORE writing to S3/disk (lock released on immediate commit)
    if not _reserve_user_quota(db, current_user.id, file_size):
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload blocked atomically: concurrent quota exhaustion for '{clean_original_name}' ({file_size} B)",
            user=current_user,
            resource=clean_original_name,
            status="FAILURE",
            activity_category="FILE",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=400,
            detail="Storage quota exceeded by concurrent upload activity.",
        )

    try:
        storage_path = storage.write_prepared_upload(stored_filename, payload, mime_type, file_hash)
    except HTTPException:
        _release_user_quota(db, current_user.id, file_size, commit=True)
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload failed during storage write for '{clean_original_name}'; reserved quota released",
            user=current_user,
            resource=clean_original_name,
            status="FAILURE",
            activity_category="FILE",
            request=request,
            isolated=True,
        )
        raise
    except Exception as exc:
        _release_user_quota(db, current_user.id, file_size, commit=True)
        raise HTTPException(status_code=502, detail=f"Storage write failed: {str(exc)}") from exc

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
    db.flush()

    record_event(
        db,
        action="FILE_UPLOADED",
        details=f"Uploaded '{db_file.original_name}' ({file_size} B, {algo}, {provider_name}, SHA256: {file_hash[:12]}...)",
        user=current_user,
        file_id=db_file.id,
        resource=db_file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    try:
        db.commit()
    except Exception as exc:
        db.rollback()
        storage.delete_file(stored_filename)
        _release_user_quota(db, current_user.id, file_size, commit=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to persist uploaded file metadata; storage object was cleaned up.",
        ) from exc
    db.refresh(db_file)
    delete_cache(f"dashboard_stats:{current_user.id}")

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=current_user.id,
        notification_type="UPLOAD_COMPLETED",
        severity="INFO",
        title=f"Upload Completed: '{db_file.original_name}'",
        description=f"Encrypted ({algo}) and stored cleanly via {provider_name.upper()} vault.",
        resource=db_file.original_name,
    )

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


@router.get("/shared-by-me", response_model=List[SharedByMeItem])
def list_shared_by_me(
    request: Request,
    include_inactive: bool = Query(True, description="Include revoked or expired outbound share records"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve outbound sharing links and recipient permissions issued by the current user."""
    now = datetime.now(timezone.utc)
    rows = (
        db.query(FilePermission, File)
        .join(File, FilePermission.file_id == File.id)
        .filter(
            File.owner_id == current_user.id,
            File.is_trashed == False,
        )
        .order_by(FilePermission.created_at.desc())
        .all()
    )
    base_url = str(request.base_url).rstrip("/")
    results = []
    for perm, file_obj in rows:
        is_expired = bool(perm.expires_at and now > _to_utc(perm.expires_at))
        if not include_inactive and (perm.is_revoked or is_expired):
            continue
        results.append(
            SharedByMeItem(
                permission_id=perm.id,
                share_token=perm.share_token,
                share_url=f"{base_url}/api/v1/files/shared/{perm.share_token}",
                access_level=perm.access_level,
                shared_with_email=perm.shared_with_email,
                expires_at=perm.expires_at,
                is_revoked=bool(perm.is_revoked),
                is_expired=is_expired,
                created_at=perm.created_at,
                file=file_obj,
            )
        )
    return results


@router.get("/shared/{share_token}")
def access_shared_file(
    share_token: str,
    request: Request,
    download: bool = Query(False),
    db: Session = Depends(get_db),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Public access endpoint to inspect metadata or download a shared file (decrypts on the fly)."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token).first()
    if not permission:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Invalid share link token requested",
            username="PublicShareLink",
            resource=f"share:{share_token[:8]}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=404, detail="Shared link is invalid or expired")

    if permission.is_revoked:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Attempted access using revoked share link",
            username="PublicShareLink",
            file_id=permission.file_id,
            resource=f"share:{share_token[:8]}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=410, detail="This shared link has been revoked by the owner")

    if permission.expires_at and datetime.now(timezone.utc) > _to_utc(permission.expires_at):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Attempted access using expired share link",
            username="PublicShareLink",
            file_id=permission.file_id,
            resource=f"share:{share_token[:8]}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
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
                record_event(
                    db,
                    action="FILE_DOWNLOADED",
                    details=f"Shared download integrity check failed for '{file.original_name}'",
                    user_id=permission.shared_with_user_id or file.owner_id,
                    username=permission.shared_with_email or "PublicShareLink",
                    file_id=file.id,
                    resource=file.original_name,
                    status="FAILURE",
                    activity_category="SECURITY",
                    request=request,
                    isolated=True,
                )
                raise HTTPException(status_code=500, detail="File integrity verification failed")

        _increment_download_counter(file.id)
        record_event(
            db,
            action="FILE_DOWNLOADED",
            details=f"Downloaded '{file.original_name}' via shared link ({permission.access_level})",
            user_id=permission.shared_with_user_id or file.owner_id,
            username=permission.shared_with_email or "PublicShareLink",
            file_id=file.id,
            resource=file.original_name,
            status="SUCCESS",
            activity_category="FILE",
            request=request,
        )
        safe_name = os.path.basename(file.original_name).replace('"', "")
        return Response(
            content=plaintext,
            media_type=file.mime_type,
            headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
        )

    record_event(
        db,
        action="FILE_ACCESSED",
        details=f"Viewed shared file metadata for '{file.original_name}'",
        user_id=permission.shared_with_user_id or file.owner_id,
        username=permission.shared_with_email or "PublicShareLink",
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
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
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Revoke an active share link so recipients can no longer access it."""
    permission = db.query(FilePermission).filter(FilePermission.id == permission_id).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Share permission not found")

    file = db.query(File).filter(File.id == permission.file_id).first()
    if not file or (file.owner_id != current_user.id and current_user.role.lower() != "admin"):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Unauthorized attempt to revoke share permission '{permission_id}'",
            user=current_user,
            file_id=permission.file_id,
            resource=file.original_name if file else permission_id,
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=403, detail="Not authorized to revoke this share link")

    permission.is_revoked = True
    db.add(permission)
    record_event(
        db,
        action="SHARE_REVOKED",
        details=f"Revoked share link for '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()

    from app.services.audit_service import extract_request_meta
    from app.services.detection_service import evaluate_event_trigger
    from app.services.email_service import send_permission_changed_email
    from app.services.notification_service import create_notification

    if permission.shared_with_user_id:
        create_notification(
            db,
            recipient_user_id=permission.shared_with_user_id,
            notification_type="SHARE_REVOKED",
            severity="MEDIUM",
            title=f"Shared Access Revoked: '{file.original_name}'",
            description=f"{current_user.full_name} revoked your access to '{file.original_name}'.",
            resource=file.original_name,
        )
    target_user = (
        db.query(User).filter(User.id == permission.shared_with_user_id).first()
        if permission.shared_with_user_id
        else None
    )
    recipient_email = (target_user.email if target_user else permission.shared_with_email)
    if recipient_email:
        send_permission_changed_email(
            db,
            recipient_email=recipient_email,
            recipient_user=target_user,
            actor_name=current_user.full_name,
            file_name=file.original_name,
            change_summary=f"{current_user.full_name} revoked your shared access to '{file.original_name}'.",
        )
    req_ip, _ = extract_request_meta(request)
    evaluate_event_trigger(
        action="SHARE_REVOKED",
        user_id=current_user.id,
        username=current_user.email,
        ip_address=req_ip,
        resource=file.original_name,
    )

    return {"message": "Share link revoked successfully"}


@router.get("/{file_id}", response_model=FileResponse)
def get_file_details(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve detailed metadata for a specific file."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, request=request)
    record_event(
        db,
        action="FILE_ACCESSED",
        details=f"Inspected details for '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )
    return file


@router.get("/{file_id}/download")
def download_file(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Decrypt (if AES-256 encrypted), verify SHA-256 integrity, and stream file download."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, request=request)
    active_storage = _resolve_file_storage(file, storage)
    plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)

    if file.file_hash:
        computed_hash = hashlib.sha256(plaintext).hexdigest()
        if computed_hash != file.file_hash:
            record_event(
                db,
                action="FILE_DOWNLOADED",
                details=f"Integrity mismatch blocked download of '{file.original_name}'",
                user=current_user,
                file_id=file.id,
                resource=file.original_name,
                status="FAILURE",
                activity_category="SECURITY",
                request=request,
                isolated=True,
            )
            raise HTTPException(
                status_code=500,
                detail="File integrity verification failed: checksum mismatch detected.",
            )

    _increment_download_counter(file.id)

    record_event(
        db,
        action="FILE_DOWNLOADED",
        details=f"Downloaded decrypted '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )

    safe_name = os.path.basename(file.original_name).replace('"', "")
    return Response(
        content=plaintext,
        media_type=file.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@router.get("/{file_id}/preview")
def preview_file(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider),
):
    """Decrypts (if AES-256 encrypted), verifies SHA-256 integrity, and returns safe inline preview bytes."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, request=request)
    active_storage = _resolve_file_storage(file, storage)
    plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)

    if file.file_hash:
        computed_hash = hashlib.sha256(plaintext).hexdigest()
        if computed_hash != file.file_hash:
            record_event(
                db,
                action="FILE_ACCESSED",
                details=f"Integrity mismatch blocked preview of '{file.original_name}'",
                user=current_user,
                file_id=file.id,
                resource=file.original_name,
                status="FAILURE",
                activity_category="SECURITY",
                request=request,
                isolated=True,
            )
            raise HTTPException(
                status_code=500,
                detail="File integrity verification failed: checksum mismatch detected.",
            )

    record_event(
        db,
        action="FILE_ACCESSED",
        details=f"Previewed decrypted '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )

    safe_name = os.path.basename(file.original_name).replace('"', "")
    raw_mime = (file.mime_type or "application/octet-stream").lower()
    # Neutralize active scripts in SVG/HTML previews by serving as plain text
    safe_mime = "text/plain; charset=utf-8" if raw_mime in ("text/html", "image/svg+xml", "application/javascript", "text/javascript") else file.mime_type
    return Response(
        content=plaintext,
        media_type=safe_mime,
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/{file_id}/verify", response_model=FileIntegrityResponse)
def verify_file_integrity(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider),
):
    """Verify stored AES-256-GCM authentication tag and SHA-256 digest without downloading."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, request=request)
    file_provider = getattr(file, "storage_provider", "local") or "local"
    active_storage = _resolve_file_storage(file, storage)
    plaintext = active_storage.read_file_bytes(file.filename, is_encrypted=file.is_encrypted)
    computed_hash = hashlib.sha256(plaintext).hexdigest()
    integrity_ok = (file.file_hash == computed_hash) if file.file_hash else True

    record_event(
        db,
        action="INTEGRITY_VERIFY",
        details=f"Integrity check {'PASSED' if integrity_ok else 'FAILED'} for '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS" if integrity_ok else "FAILURE",
        activity_category="FILE",
        request=request,
    )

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
    request: Request,
    expires_in_seconds: Optional[int] = Query(None, ge=30, le=3600),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider),
):
    """Generate a time-limited private AWS S3 presigned URL for an S3-backed file."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, request=request)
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

    record_event(
        db,
        action="S3_PRESIGNED_URL",
        details=f"Generated {ttl}s AWS S3 presigned URL for '{file.original_name}'",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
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
    request: Request,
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
        request=request,
    )

    changes = []
    if file_in.original_name is not None:
        cleaned_name = os.path.basename(file_in.original_name.strip())
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="File name cannot be empty")
        changes.append(f"renamed to '{cleaned_name}'")
        file.original_name = cleaned_name
    if file_in.folder_id is not None and is_owner:
        if file_in.folder_id == "":
            file.folder_id = None
            changes.append("moved to Root")
        else:
            folder = db.query(Folder).filter(Folder.id == file_in.folder_id, Folder.owner_id == current_user.id).first()
            if not folder:
                raise HTTPException(status_code=404, detail="Destination folder not found")
            file.folder_id = folder.id
            changes.append(f"moved to folder '{folder.name}'")
    if file_in.is_starred is not None and is_owner:
        file.is_starred = file_in.is_starred
        changes.append("starred" if file_in.is_starred else "unstarred")
    if file_in.is_trashed is not None and is_owner:
        file.is_trashed = file_in.is_trashed
        changes.append("moved to trash" if file_in.is_trashed else "restored from trash")

    db.add(file)
    record_event(
        db,
        action="PERMISSION_UPDATED",
        details=f"Updated '{file.original_name}': {', '.join(changes) if changes else 'metadata synced'}",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(file)
    delete_cache(f"dashboard_stats:{current_user.id}")

    return file


@router.delete("/{file_id}")
def delete_file(
    file_id: str,
    request: Request,
    permanent: bool = Query(False, description="Permanent deletion from disk and release of quota"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Move file to trash or permanently delete it."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True, request=request)

    if not permanent and not file.is_trashed:
        file.is_trashed = True
        db.add(file)
        record_event(
            db,
            action="FILE_DELETED",
            details=f"Moved file '{file.original_name}' to trash",
            user=current_user,
            file_id=file.id,
            resource=file.original_name,
            status="SUCCESS",
            activity_category="FILE",
            request=request,
            commit=False,
        )
        db.commit()
        delete_cache(f"dashboard_stats:{current_user.id}")
        return {"message": f"'{file.original_name}' moved to trash"}

    active_storage = _resolve_file_storage(file, storage)
    active_storage.delete_file(file.filename)
    _release_user_quota(db, current_user.id, file.file_size_bytes, commit=False)

    deleted_name = file.original_name
    record_event(
        db,
        action="FILE_DELETED",
        details=f"Permanently deleted file '{deleted_name}' ({file.file_size_bytes} B freed)",
        user=current_user,
        file_id=None,
        resource=deleted_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    db.delete(file)
    db.commit()
    delete_cache(f"dashboard_stats:{current_user.id}")

    return {"message": f"'{deleted_name}' permanently deleted and storage quota freed"}


@router.get("/{file_id}/shares", response_model=List[FilePermissionSummary])
def list_file_shares(
    file_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all share links and user permissions generated for a file owned by current user."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True, request=request)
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


@router.patch("/{file_id}/shares/{permission_id}", response_model=FilePermissionSummary)
def update_share_permission(
    file_id: str,
    permission_id: str,
    perm_in: FilePermissionUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Update access level or expiry on an active share permission (owner/admin only)."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True, request=request)
    permission = (
        db.query(FilePermission)
        .filter(FilePermission.id == permission_id, FilePermission.file_id == file.id)
        .first()
    )
    if not permission:
        raise HTTPException(status_code=404, detail="Share permission not found")
    if permission.is_revoked:
        raise HTTPException(status_code=400, detail="Cannot update a revoked share permission")

    updates = []
    if perm_in.access_level is not None:
        normalized_access = perm_in.access_level.lower().strip()
        if normalized_access not in ("viewer", "editor"):
            raise HTTPException(status_code=400, detail="access_level must be 'viewer' or 'editor'")
        permission.access_level = normalized_access
        updates.append(f"access_level={normalized_access}")

    if perm_in.expires_in_hours is not None:
        permission.expires_at = datetime.now(timezone.utc) + timedelta(hours=perm_in.expires_in_hours)
        updates.append(f"expires_in_hours={perm_in.expires_in_hours}")

    db.add(permission)
    record_event(
        db,
        action="PERMISSION_UPDATED",
        details=f"Updated share permission for '{file.original_name}' ({', '.join(updates) if updates else 'no changes'})",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(permission)

    from app.services.audit_service import extract_request_meta
    from app.services.detection_service import evaluate_event_trigger
    from app.services.email_service import send_permission_changed_email
    from app.services.notification_service import create_notification

    if permission.shared_with_user_id:
        create_notification(
            db,
            recipient_user_id=permission.shared_with_user_id,
            notification_type="PERMISSION_CHANGED",
            severity="INFO",
            title=f"Permission Updated: '{file.original_name}'",
            description=f"{current_user.full_name} updated your access on '{file.original_name}' ({permission.access_level}).",
            resource=file.original_name,
        )
    target_user = (
        db.query(User).filter(User.id == permission.shared_with_user_id).first()
        if permission.shared_with_user_id
        else None
    )
    recipient_email = (target_user.email if target_user else permission.shared_with_email)
    if recipient_email:
        send_permission_changed_email(
            db,
            recipient_email=recipient_email,
            recipient_user=target_user,
            actor_name=current_user.full_name,
            file_name=file.original_name,
            change_summary=f"{current_user.full_name} updated your access on '{file.original_name}' to {permission.access_level}.",
        )
    req_ip, _ = extract_request_meta(request)
    evaluate_event_trigger(
        action="PERMISSION_UPDATED",
        user_id=current_user.id,
        username=current_user.email,
        ip_address=req_ip,
        resource=file.original_name,
    )

    base_url = str(request.base_url).rstrip("/")
    return FilePermissionSummary(
        id=permission.id,
        file_id=permission.file_id,
        access_level=permission.access_level,
        share_token=permission.share_token,
        share_url=f"{base_url}/api/v1/files/shared/{permission.share_token}",
        shared_with_email=permission.shared_with_email,
        expires_at=permission.expires_at,
        is_revoked=permission.is_revoked,
        created_at=permission.created_at,
    )


@router.post("/{file_id}/share", response_model=FileShareResponse)
def share_file(
    file_id: str,
    share_in: FileShareRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Generate a secure, expiring share link token (optionally targeted to a user email)."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True, request=request)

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
    record_event(
        db,
        action="FILE_SHARED",
        details=f"Shared '{file.original_name}' ({normalized_access}{target_desc})",
        user=current_user,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(permission)
    delete_cache(f"dashboard_stats:{current_user.id}")

    from app.services.audit_service import extract_request_meta
    from app.services.detection_service import evaluate_event_trigger
    from app.services.email_service import send_file_share_invitation_email
    from app.services.notification_service import create_notification

    if target_user_id:
        create_notification(
            db,
            recipient_user_id=target_user_id,
            notification_type="FILE_SHARED",
            severity="INFO",
            title=f"File Shared With You: '{file.original_name}'",
            description=f"New file-sharing invitation from {current_user.full_name} ({normalized_access} access).",
            resource=file.original_name,
        )
    else:
        create_notification(
            db,
            recipient_user_id=current_user.id,
            notification_type="FILE_SHARED",
            severity="INFO",
            title=f"Share Link Created: '{file.original_name}'",
            description=f"Generated {normalized_access} link for '{file.original_name}'.",
            resource=file.original_name,
        )
    if target_email:
        invited_user = db.query(User).filter(User.id == target_user_id).first() if target_user_id else None
        send_file_share_invitation_email(
            db,
            recipient_email=target_email,
            recipient_user=invited_user,
            sender_name=current_user.full_name,
            file_name=file.original_name,
            access_level=normalized_access,
            share_token=share_token,
            expires_at=expires_at,
        )
    req_ip, _ = extract_request_meta(request)
    evaluate_event_trigger(
        action="FILE_SHARED",
        user_id=current_user.id,
        username=current_user.email,
        ip_address=req_ip,
        resource=file.original_name,
    )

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
