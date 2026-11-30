import os
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form, status, Query, Request
from fastapi.responses import FileResponse as FastAPIFIleResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.core.config import settings
from app.core.database import get_db
from app.core.mongodb import log_mongo_event
from app.core.redis_client import set_cache, get_cache
from app.models.file import File
from app.models.folder import Folder
from app.models.user import User
from app.models.permission import FilePermission
from app.models.audit import AuditLog
from app.schemas.file_schema import FileResponse, FileShareRequest, FileShareResponse, FileUpdate
from app.services.auth_service import get_current_user, require_not_guest
from app.services.storage_service import get_storage_provider, StorageProvider

router = APIRouter()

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
    4. Streams file to storage provider computing SHA-256 integrity hash.
    5. Checks user storage quota.
    6. Records metadata in PostgreSQL and logs to MongoDB.
    """
    raw_filename = file.filename or "unnamed_file"
    _, ext = os.path.splitext(raw_filename)
    ext_lower = ext.lower()

    # Security: File type validation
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

    # Resolve duplicate filename
    clean_original_name = get_unique_filename(db, current_user.id, folder_id, raw_filename)

    # Save to storage provider
    stored_filename, storage_path, file_size, file_hash = storage.save_file(file)

    # Check quota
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

    # Guess MIME type if unknown or generic
    mime_type = file.content_type
    if not mime_type or mime_type == "application/octet-stream":
        guessed_type, _ = mimetypes.guess_type(clean_original_name)
        mime_type = guessed_type or "application/octet-stream"

    # Create file record
    db_file = File(
        owner_id=current_user.id,
        folder_id=folder_id if folder_id else None,
        filename=stored_filename,
        original_name=clean_original_name,
        storage_path=storage_path,
        mime_type=mime_type,
        file_size_bytes=file_size,
        file_hash=file_hash,
        is_starred=False,
        is_trashed=False
    )
    db.add(db_file)

    # Update user storage used
    current_user.storage_used_bytes += file_size
    db.add(current_user)

    # Log in PostgreSQL audit trail
    audit = AuditLog(
        user_id=current_user.id,
        file_id=db_file.id,
        action="UPLOAD",
        details=f"Uploaded '{db_file.original_name}' ({file_size} B, SHA256: {file_hash[:12]}...)"
    )
    db.add(audit)
    db.commit()
    db.refresh(db_file)

    # Log in MongoDB document store
    log_mongo_event("file_activity_logs", {
        "action": "UPLOAD",
        "file_id": db_file.id,
        "owner_id": current_user.id,
        "filename": db_file.original_name,
        "size_bytes": file_size,
        "file_hash_sha256": file_hash,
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

@router.get("/{file_id}", response_model=FileResponse)
def get_file_details(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve detailed metadata for a specific file."""
    file = db.query(File).filter(File.id == file_id, File.owner_id == current_user.id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")
    return file

@router.get("/{file_id}/download")
def download_file(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Download an authentic copy of the file with verification."""
    file = db.query(File).filter(File.id == file_id, File.owner_id == current_user.id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    physical_path = storage.get_file_path(file.filename)
    
    # Audit trail (PostgreSQL)
    audit = AuditLog(
        user_id=current_user.id,
        file_id=file.id,
        action="DOWNLOAD",
        details=f"Downloaded '{file.original_name}'"
    )
    db.add(audit)
    db.commit()

    # Log in MongoDB
    log_mongo_event("file_activity_logs", {
        "action": "DOWNLOAD",
        "file_id": file.id,
        "owner_id": current_user.id,
        "filename": file.original_name,
        "size_bytes": file.file_size_bytes
    })

    return FastAPIFIleResponse(
        path=physical_path,
        filename=file.original_name,
        media_type=file.mime_type
    )

@router.patch("/{file_id}", response_model=FileResponse)
def update_file(
    file_id: str,
    file_in: FileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Update file attributes (rename, move folder, star, trash)."""
    file = db.query(File).filter(File.id == file_id, File.owner_id == current_user.id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    if file_in.original_name is not None:
        file.original_name = file_in.original_name.strip()
    if file_in.folder_id is not None:
        if file_in.folder_id == "":
            file.folder_id = None
        else:
            folder = db.query(Folder).filter(Folder.id == file_in.folder_id, Folder.owner_id == current_user.id).first()
            if not folder:
                raise HTTPException(status_code=404, detail="Destination folder not found")
            file.folder_id = folder.id
    if file_in.is_starred is not None:
        file.is_starred = file_in.is_starred
    if file_in.is_trashed is not None:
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
    file = db.query(File).filter(File.id == file_id, File.owner_id == current_user.id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    if not permanent and not file.is_trashed:
        file.is_trashed = True
        db.add(file)
        db.commit()

        log_mongo_event("file_activity_logs", {
            "action": "SOFT_DELETE",
            "file_id": file.id,
            "owner_id": current_user.id,
            "filename": file.original_name
        })
        return {"message": f"'{file.original_name}' moved to trash"}

    # Permanent deletion
    storage.delete_file(file.filename)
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

    log_mongo_event("file_activity_logs", {
        "action": "PERMANENT_DELETE",
        "file_id": file.id,
        "owner_id": current_user.id,
        "filename": file.original_name,
        "freed_bytes": file.file_size_bytes
    })

    return {"message": f"'{file.original_name}' permanently deleted and storage quota freed"}

@router.post("/{file_id}/share", response_model=FileShareResponse)
def share_file(
    file_id: str,
    share_in: FileShareRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Generate a secure, expiring share link token for a file."""
    file = db.query(File).filter(File.id == file_id, File.owner_id == current_user.id).first()
    if not file:
        raise HTTPException(status_code=404, detail="File not found")

    share_token = uuid.uuid4().hex
    expires_at = None
    if share_in.expires_in_hours:
        expires_at = datetime.now(timezone.utc) + timedelta(hours=share_in.expires_in_hours)

    permission = FilePermission(
        file_id=file.id,
        access_level=share_in.access_level,
        share_token=share_token,
        expires_at=expires_at
    )
    db.add(permission)

    audit = AuditLog(
        user_id=current_user.id,
        file_id=file.id,
        action="SHARE",
        details=f"Generated share link token: {share_token} (Access: {share_in.access_level})"
    )
    db.add(audit)
    db.commit()

    log_mongo_event("file_activity_logs", {
        "action": "SHARE",
        "file_id": file.id,
        "owner_id": current_user.id,
        "access_level": share_in.access_level,
        "share_token": share_token,
        "expires_at": expires_at.isoformat() if expires_at else None
    })

    base_url = str(request.base_url).rstrip("/")
    share_url = f"{base_url}/api/v1/files/shared/{share_token}"

    return FileShareResponse(
        share_token=share_token,
        share_url=share_url,
        access_level=share_in.access_level,
        expires_at=expires_at,
        file=file
    )

@router.get("/shared/{share_token}")
def access_shared_file(
    share_token: str,
    download: bool = Query(False),
    db: Session = Depends(get_db),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """Public access endpoint to view metadata or download a shared file."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Shared link is invalid or expired")

    if permission.expires_at and datetime.now(timezone.utc) > permission.expires_at.replace(tzinfo=timezone.utc):
        raise HTTPException(status_code=410, detail="This shared link has expired")

    file = db.query(File).filter(File.id == permission.file_id).first()
    if not file or file.is_trashed:
        raise HTTPException(status_code=404, detail="The shared file no longer exists")

    if download:
        physical_path = storage.get_file_path(file.filename)
        log_mongo_event("file_activity_logs", {
            "action": "SHARED_DOWNLOAD",
            "file_id": file.id,
            "share_token": share_token
        })
        return FastAPIFIleResponse(
            path=physical_path,
            filename=file.original_name,
            media_type=file.mime_type
        )

    return {
        "file_name": file.original_name,
        "mime_type": file.mime_type,
        "file_size_bytes": file.file_size_bytes,
        "access_level": permission.access_level,
        "download_url": f"/api/v1/files/shared/{share_token}?download=true"
    }
