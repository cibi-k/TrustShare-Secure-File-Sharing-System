import os
import hashlib
import mimetypes
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form, status, Query, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import case, func, or_, update

from app.core.config import settings
from app.core.database import get_db
from app.core.redis_client import get_redis_client, delete_cache
from app.models.file import File
from app.models.folder import Folder
from app.models.organization import Organization, OrganizationMember, Team, TeamMember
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
from app.services.auth_service import get_current_user, require_admin, require_not_guest
from app.services.organization_service import (
    get_primary_organization_membership,
    require_org_membership,
)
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


def _reserve_org_quota(db: Session, organization_id: str, size_bytes: int) -> bool:
    """Atomically reserves organization workspace quota prior to storage I/O."""
    if size_bytes <= 0:
        return True
    res = db.execute(
        update(Organization)
        .where(Organization.id == organization_id)
        .where((Organization.storage_used_bytes + size_bytes) <= Organization.storage_quota_bytes)
        .values(storage_used_bytes=Organization.storage_used_bytes + size_bytes)
    )
    db.commit()
    return getattr(res, "rowcount", 0) == 1


def _release_org_quota(db: Session, organization_id: str, size_bytes: int, commit: bool = True) -> None:
    """Atomically frees organization workspace storage quota safely."""
    if size_bytes <= 0:
        return
    db.execute(
        update(Organization)
        .where(Organization.id == organization_id)
        .values(
            storage_used_bytes=case(
                (Organization.storage_used_bytes >= size_bytes, Organization.storage_used_bytes - size_bytes),
                else_=0,
            )
        )
    )
    if commit:
        db.commit()


def _invalidate_dashboard_caches(db: Session, user_id: str, organization_id: Optional[str] = None) -> None:
    delete_cache(f"dashboard_stats:{user_id}")
    if organization_id:
        delete_cache(f"dashboard_stats:org:{organization_id}:{user_id}")
        members = (
            db.query(OrganizationMember.user_id)
            .filter(
                OrganizationMember.organization_id == organization_id,
                OrganizationMember.status == "active",
                OrganizationMember.user_id.isnot(None),
            )
            .all()
        )
        for (uid,) in members:
            delete_cache(f"dashboard_stats:org:{organization_id}:{uid}")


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

    if file.organization_id:
        pair = get_primary_organization_membership(db, current_user, organization_id=file.organization_id)
        if pair:
            org, org_member = pair
            if not org.is_active:
                raise HTTPException(status_code=403, detail="This organization workspace is currently suspended.")
            is_org_manager = org_member.member_role in ("owner", "manager")
            if require_owner:
                if file.owner_id == current_user.id or is_org_manager:
                    return file, True
                record_event(
                    db,
                    action="UNAUTHORIZED_ACCESS",
                    details=f"Organization member ({org_member.member_role}) denied owner/manager action on '{file.original_name}'",
                    user=current_user,
                    organization_id=file.organization_id,
                    file_id=file.id,
                    resource=file.original_name,
                    status="DENIED",
                    activity_category="SECURITY",
                    request=request,
                    isolated=True,
                )
                raise HTTPException(status_code=403, detail="Only the uploader or an Organization Owner/Manager can perform this action")
            if require_editor and org_member.member_role not in ("owner", "manager", "member"):
                record_event(
                    db,
                    action="UNAUTHORIZED_ACCESS",
                    details=f"Organization viewer denied edit on '{file.original_name}'",
                    user=current_user,
                    organization_id=file.organization_id,
                    file_id=file.id,
                    resource=file.original_name,
                    status="DENIED",
                    activity_category="SECURITY",
                    request=request,
                    isolated=True,
                )
                raise HTTPException(status_code=403, detail="Organization viewers have read-only access.")
            return file, is_org_manager or (file.owner_id == current_user.id)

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
    user_team_ids = [
        row[0]
        for row in db.query(TeamMember.team_id)
        .filter(TeamMember.user_id == current_user.id)
        .all()
    ]
    perm_filters = [
        FilePermission.shared_with_user_id == current_user.id,
        func.lower(FilePermission.shared_with_email) == current_user.email.lower(),
    ]
    if user_team_ids:
        perm_filters.append(FilePermission.team_id.in_(user_team_ids))

    perms = (
        db.query(FilePermission)
        .filter(
            FilePermission.file_id == file_id,
            FilePermission.is_revoked == False,
            or_(*perm_filters),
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
    organization_id: Optional[str] = Form(None),
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
    storage: StorageProvider = Depends(get_storage_provider)
):
    """
    Secure file upload workflow (supports personal & organization workspaces):
    1. Validates organization membership (if organization workspace) or personal scope.
    2. Validates folder ownership and extension allowlist.
    3. Computes plaintext SHA-256 hash and encrypts with AES-256-GCM at rest.
    4. Atomically reserves user or organization storage quota before S3/disk write.
    5. Records metadata & audit log in PostgreSQL.
    """
    target_org = None
    if workspace == "organization" or (organization_id and organization_id.strip()):
        target_org, _ = require_org_membership(
            db,
            user=current_user,
            organization_id=organization_id.strip() if organization_id else None,
            allowed_roles=("owner", "manager", "member"),
            request=request,
        )

    raw_filename = os.path.basename(file.filename or "unnamed_file") or "unnamed_file"
    _, ext = os.path.splitext(raw_filename)
    ext_lower = ext.lower()

    if ext_lower not in settings.ALLOWED_EXTENSIONS:
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Blocked unsupported file upload '{raw_filename}' ({ext_lower or 'no ext'})",
            user=current_user,
            organization_id=target_org.id if target_org else None,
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
        if target_org:
            folder = db.query(Folder).filter(Folder.id == folder_id, Folder.organization_id == target_org.id).first()
        else:
            folder = db.query(Folder).filter(
                Folder.id == folder_id,
                Folder.owner_id == current_user.id,
                Folder.organization_id.is_(None),
            ).first()
        if not folder:
            raise HTTPException(status_code=404, detail="Selected folder not found")

    clean_original_name = get_unique_filename(db, current_user.id, folder_id, raw_filename)
    available_quota = (
        max(0, target_org.storage_quota_bytes - target_org.storage_used_bytes)
        if target_org
        else max(0, current_user.storage_quota_bytes - current_user.storage_used_bytes)
    )
    if available_quota <= 0:
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload blocked before storage write: quota exhausted for '{clean_original_name}'",
            user=current_user,
            organization_id=target_org.id if target_org else None,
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
                organization_id=target_org.id if target_org else None,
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
    reserved = (
        _reserve_org_quota(db, target_org.id, file_size)
        if target_org
        else _reserve_user_quota(db, current_user.id, file_size)
    )
    if not reserved:
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload blocked atomically: concurrent quota exhaustion for '{clean_original_name}' ({file_size} B)",
            user=current_user,
            organization_id=target_org.id if target_org else None,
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
        if target_org:
            _release_org_quota(db, target_org.id, file_size, commit=True)
        else:
            _release_user_quota(db, current_user.id, file_size, commit=True)
        record_event(
            db,
            action="FILE_UPLOADED",
            details=f"Upload failed during storage write for '{clean_original_name}'; reserved quota released",
            user=current_user,
            organization_id=target_org.id if target_org else None,
            resource=clean_original_name,
            status="FAILURE",
            activity_category="FILE",
            request=request,
            isolated=True,
        )
        raise
    except Exception as exc:
        if target_org:
            _release_org_quota(db, target_org.id, file_size, commit=True)
        else:
            _release_user_quota(db, current_user.id, file_size, commit=True)
        raise HTTPException(status_code=502, detail=f"Storage write failed: {str(exc)}") from exc

    algo = active_encryption_algorithm()
    provider_name = getattr(storage, "provider_name", "local")
    db_file = File(
        owner_id=current_user.id,
        folder_id=folder_id if folder_id else None,
        organization_id=target_org.id if target_org else None,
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
        organization_id=target_org.id if target_org else None,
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
        if target_org:
            _release_org_quota(db, target_org.id, file_size, commit=True)
        else:
            _release_user_quota(db, current_user.id, file_size, commit=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to persist uploaded file metadata; storage object was cleaned up.",
        ) from exc
    db.refresh(db_file)
    _invalidate_dashboard_caches(db, current_user.id, target_org.id if target_org else None)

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
    request: Request,
    folder_id: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
    is_starred: Optional[bool] = None,
    is_trashed: bool = False,
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    organization_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve list of personal or organization files with filtering by folder, category, search, and trash status."""
    if workspace == "organization" or organization_id:
        target_org, _ = require_org_membership(
            db,
            user=current_user,
            organization_id=organization_id,
            request=request,
        )
        query = db.query(File).filter(File.organization_id == target_org.id, File.is_trashed == is_trashed)
    else:
        query = db.query(File).filter(
            File.owner_id == current_user.id,
            File.organization_id.is_(None),
            File.is_trashed == is_trashed,
        )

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
    include_unavailable: bool = Query(False, description="Include expired or revoked share invitations"),
    scope: Optional[str] = Query(None, max_length=20),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve files and invitations shared directly with this user."""
    now = datetime.now(timezone.utc)
    user_team_ids = [
        row[0]
        for row in db.query(TeamMember.team_id)
        .filter(TeamMember.user_id == current_user.id)
        .all()
    ]
    share_match = [
        FilePermission.shared_with_user_id == current_user.id,
        func.lower(FilePermission.shared_with_email) == current_user.email.lower(),
    ]
    if user_team_ids:
        share_match.append(FilePermission.team_id.in_(user_team_ids))

    q = (
        db.query(FilePermission, File, User)
        .join(File, FilePermission.file_id == File.id)
        .join(User, File.owner_id == User.id)
        .filter(
            File.is_trashed == False,
            or_(*share_match),
        )
    )
    if not include_unavailable:
        q = q.filter(FilePermission.is_revoked == False)
    if scope and scope.strip():
        q = q.filter(FilePermission.share_scope == scope.strip().lower())

    rows = q.order_by(FilePermission.created_at.desc()).all()

    org_ids = {f.organization_id for _, f, _ in rows if f.organization_id}
    org_map = (
        {o.id: o.name for o in db.query(Organization).filter(Organization.id.in_(org_ids)).all()}
        if org_ids
        else {}
    )

    items = []
    for perm, file_obj, owner in rows:
        is_expired = bool(perm.expires_at and now > _to_utc(perm.expires_at))
        is_revoked = bool(perm.is_revoked)
        if not include_unavailable and (is_expired or is_revoked):
            continue

        inv_status = getattr(perm, "invitation_status", None) or "accepted"
        if inv_status == "declined":
            status_label = "declined"
        elif is_revoked:
            status_label = "revoked"
        elif is_expired:
            status_label = "expired"
        elif inv_status == "pending":
            status_label = "pending"
        else:
            status_label = "active"

        items.append(
            SharedWithMeItem(
                permission_id=perm.id,
                share_token=perm.share_token,
                access_level=perm.access_level,
                share_scope=getattr(perm, "share_scope", "external") or "external",
                invitation_status=inv_status,
                status_label=status_label,
                is_revoked=is_revoked,
                is_expired=is_expired,
                expires_at=perm.expires_at,
                shared_by_name=owner.full_name,
                shared_by_email=owner.email,
                organization_name=org_map.get(file_obj.organization_id) if file_obj.organization_id else None,
                file=file_obj,
            )
        )
    return items


@router.get("/shared-by-me", response_model=List[SharedByMeItem])
def list_shared_by_me(
    request: Request,
    include_inactive: bool = Query(True, description="Include revoked or expired outbound share records"),
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    organization_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve outbound sharing links and recipient permissions issued by the user or organization."""
    now = datetime.now(timezone.utc)
    q = db.query(FilePermission, File).join(File, FilePermission.file_id == File.id).filter(File.is_trashed == False)
    if workspace == "organization" or organization_id:
        target_org, _ = require_org_membership(
            db,
            user=current_user,
            organization_id=organization_id,
            request=request,
        )
        q = q.filter(File.organization_id == target_org.id)
    else:
        q = q.filter(File.owner_id == current_user.id, File.organization_id.is_(None))

    rows = q.order_by(FilePermission.created_at.desc()).all()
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
                share_scope=getattr(perm, "share_scope", "external") or "external",
                invitation_status=getattr(perm, "invitation_status", "accepted") or "accepted",
                shared_with_email=perm.shared_with_email,
                expires_at=perm.expires_at,
                is_revoked=bool(perm.is_revoked),
                is_expired=is_expired,
                created_at=perm.created_at,
                file=file_obj,
            )
        )
    return results


@router.post("/invitations/{share_token}/accept")
def accept_file_share_invitation(
    share_token: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Accept a file-sharing invitation into the authenticated user's Shared With Me workspace."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token.strip()).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Share invitation link is invalid or unavailable.")
    if permission.is_revoked:
        raise HTTPException(status_code=410, detail="This share invitation was revoked by the owner.")
    now = datetime.now(timezone.utc)
    if permission.expires_at and now > _to_utc(permission.expires_at):
        raise HTTPException(status_code=410, detail="This share invitation has expired.")
    if (
        permission.shared_with_email
        and permission.shared_with_email.lower().strip() != current_user.email.lower().strip()
    ):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked cross-email invitation acceptance for token {share_token[:8]}",
            user=current_user,
            file_id=permission.file_id,
            resource=f"share:{share_token[:8]}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=403,
            detail="This invitation is addressed to a different email address.",
        )

    file_obj = db.query(File).filter(File.id == permission.file_id, File.is_trashed == False).first()
    if not file_obj:
        raise HTTPException(status_code=404, detail="Shared file is no longer available.")

    permission.shared_with_user_id = current_user.id
    if not permission.shared_with_email:
        permission.shared_with_email = current_user.email.lower().strip()
    permission.invitation_status = "accepted"
    db.add(permission)
    record_event(
        db,
        action="FILE_ACCESSED",
        details=f"Accepted file share invitation for '{file_obj.original_name}' ({permission.access_level})",
        user=current_user,
        organization_id=file_obj.organization_id,
        file_id=file_obj.id,
        resource=file_obj.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    return {
        "message": f"Invitation accepted for '{file_obj.original_name}'.",
        "file_id": file_obj.id,
        "permission_id": permission.id,
    }


@router.post("/invitations/{share_token}/decline")
def decline_file_share_invitation(
    share_token: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Decline a file-sharing invitation addressed to the authenticated user and lock access."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token.strip()).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Share invitation link is invalid or unavailable.")
    if permission.is_revoked:
        raise HTTPException(status_code=410, detail="This share invitation is already revoked or declined.")
    if (
        permission.shared_with_email
        and permission.shared_with_email.lower().strip() != current_user.email.lower().strip()
    ):
        raise HTTPException(
            status_code=403,
            detail="This invitation is addressed to a different email address.",
        )

    file_obj = db.query(File).filter(File.id == permission.file_id).first()
    permission.shared_with_user_id = current_user.id
    permission.invitation_status = "declined"
    permission.is_revoked = True
    db.add(permission)
    record_event(
        db,
        action="SHARE_INVITATION_DECLINED",
        details=f"Declined share invitation for '{file_obj.original_name if file_obj else permission.file_id}'",
        user=current_user,
        organization_id=file_obj.organization_id if file_obj else None,
        file_id=permission.file_id,
        resource=file_obj.original_name if file_obj else permission.file_id,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()

    if file_obj and file_obj.owner_id != current_user.id:
        from app.services.notification_service import create_notification

        create_notification(
            db,
            recipient_user_id=file_obj.owner_id,
            notification_type="SHARE_REVOKED",
            severity="INFO",
            title=f"Share Invitation Declined: '{file_obj.original_name}'",
            description=f"{current_user.email} declined your file-sharing invitation.",
            resource=file_obj.original_name,
        )
    return {
        "message": "Invitation declined.",
        "permission_id": permission.id,
    }


@router.get("/admin/oversight")
def admin_files_and_shares_oversight(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Platform oversight for stored files and active/revoked share invitations."""
    total_files = db.query(File).filter(File.is_trashed == False).count()
    trashed_files = db.query(File).filter(File.is_trashed == True).count()
    total_shares = db.query(FilePermission).count()
    active_shares = db.query(FilePermission).filter(FilePermission.is_revoked == False).count()
    revoked_shares = db.query(FilePermission).filter(FilePermission.is_revoked == True).count()

    recent_files_rows = (
        db.query(File, User)
        .join(User, File.owner_id == User.id)
        .order_by(File.created_at.desc())
        .limit(limit)
        .all()
    )
    org_ids = {f.organization_id for f, _ in recent_files_rows if f.organization_id}
    org_map = (
        {o.id: o.name for o in db.query(Organization).filter(Organization.id.in_(org_ids)).all()}
        if org_ids
        else {}
    )

    recent_share_rows = (
        db.query(FilePermission, File, User)
        .join(File, FilePermission.file_id == File.id)
        .join(User, File.owner_id == User.id)
        .order_by(FilePermission.created_at.desc())
        .limit(limit)
        .all()
    )
    now = datetime.now(timezone.utc)
    return {
        "summary": {
            "total_files": total_files,
            "trashed_files": trashed_files,
            "total_shares": total_shares,
            "active_shares": active_shares,
            "revoked_shares": revoked_shares,
        },
        "files": [
            {
                "id": f.id,
                "original_name": f.original_name,
                "file_size_bytes": f.file_size_bytes,
                "storage_provider": f.storage_provider,
                "is_encrypted": f.is_encrypted,
                "is_trashed": f.is_trashed,
                "owner_email": owner.email,
                "owner_role": owner.role,
                "organization_name": org_map.get(f.organization_id) if f.organization_id else None,
                "created_at": f.created_at.isoformat() if f.created_at else None,
            }
            for f, owner in recent_files_rows
        ],
        "shares": [
            {
                "id": p.id,
                "file_id": p.file_id,
                "file_name": f.original_name,
                "owner_email": owner.email,
                "shared_with_email": p.shared_with_email,
                "access_level": p.access_level,
                "share_scope": getattr(p, "share_scope", "external") or "external",
                "invitation_status": getattr(p, "invitation_status", "accepted") or "accepted",
                "is_revoked": bool(p.is_revoked),
                "is_expired": bool(p.expires_at and now > _to_utc(p.expires_at)),
                "expires_at": p.expires_at.isoformat() if p.expires_at else None,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p, f, owner in recent_share_rows
        ],
    }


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
    org = (
        db.query(Organization).filter(Organization.id == file.organization_id).first()
        if file.organization_id
        else None
    )
    existing_target_user = (
        db.query(User).filter(func.lower(User.email) == permission.shared_with_email.lower()).first()
        if permission.shared_with_email
        else None
    )
    return {
        "file_name": file.original_name,
        "mime_type": file.mime_type,
        "file_size_bytes": file.file_size_bytes,
        "file_hash": file.file_hash,
        "is_encrypted": file.is_encrypted,
        "encryption_algorithm": file.encryption_algorithm,
        "access_level": permission.access_level,
        "share_scope": getattr(permission, "share_scope", "external") or "external",
        "invitation_status": getattr(permission, "invitation_status", "accepted") or "accepted",
        "shared_with_email": permission.shared_with_email,
        "existing_account": existing_target_user is not None,
        "expires_at": permission.expires_at.isoformat() if permission.expires_at else None,
        "shared_by": owner.full_name if owner else "TrustShare User",
        "organization_name": org.name if org else None,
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
    org_authorized = False
    if file and file.organization_id:
        pair = get_primary_organization_membership(db, current_user, organization_id=file.organization_id)
        if pair and pair[0].is_active and pair[1].member_role in ("owner", "manager"):
            org_authorized = True

    if not file or (file.owner_id != current_user.id and current_user.role.lower() != "admin" and not org_authorized):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Unauthorized attempt to revoke share permission '{permission_id}'",
            user=current_user,
            organization_id=file.organization_id if file else None,
            file_id=permission.file_id,
            resource=file.original_name if file else permission_id,
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=403, detail="Not authorized to revoke this share link")

    permission.is_revoked = True
    permission.invitation_status = "revoked"
    db.add(permission)
    record_event(
        db,
        action="SHARE_REVOKED",
        details=f"Revoked share link for '{file.original_name}'",
        user=current_user,
        organization_id=file.organization_id,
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
        organization_id=file.organization_id,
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
        organization_id=file.organization_id,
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
            if file.organization_id:
                folder = db.query(Folder).filter(
                    Folder.id == file_in.folder_id,
                    Folder.organization_id == file.organization_id,
                ).first()
            else:
                folder = db.query(Folder).filter(
                    Folder.id == file_in.folder_id,
                    Folder.owner_id == current_user.id,
                    Folder.organization_id.is_(None),
                ).first()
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
        organization_id=file.organization_id,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(file)
    _invalidate_dashboard_caches(db, current_user.id, file.organization_id)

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
            organization_id=file.organization_id,
            file_id=file.id,
            resource=file.original_name,
            status="SUCCESS",
            activity_category="FILE",
            request=request,
            commit=False,
        )
        db.commit()
        _invalidate_dashboard_caches(db, current_user.id, file.organization_id)
        return {"message": f"'{file.original_name}' moved to trash"}

    active_storage = _resolve_file_storage(file, storage)
    active_storage.delete_file(file.filename)
    if file.organization_id:
        _release_org_quota(db, file.organization_id, file.file_size_bytes, commit=False)
    else:
        _release_user_quota(db, file.owner_id, file.file_size_bytes, commit=False)

    deleted_name = file.original_name
    deleted_org_id = file.organization_id
    record_event(
        db,
        action="FILE_DELETED",
        details=f"Permanently deleted file '{deleted_name}' ({file.file_size_bytes} B freed)",
        user=current_user,
        organization_id=deleted_org_id,
        file_id=None,
        resource=deleted_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    db.delete(file)
    db.commit()
    _invalidate_dashboard_caches(db, current_user.id, deleted_org_id)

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
            share_scope=getattr(p, "share_scope", "external") or "external",
            invitation_status=getattr(p, "invitation_status", "accepted") or "accepted",
            share_token=p.share_token,
            share_url=f"{base_url}/api/v1/files/shared/{p.share_token}",
            shared_with_email=p.shared_with_email,
            team_id=getattr(p, "team_id", None),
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
        share_scope=getattr(permission, "share_scope", "external") or "external",
        invitation_status=getattr(permission, "invitation_status", "accepted") or "accepted",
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
    """Generate a secure, expiring share link token (internal team or external invitation)."""
    file, _ = _get_authorized_file_or_404(db, file_id, current_user, require_owner=True, request=request)

    normalized_access = (share_in.access_level or "viewer").lower().strip()
    if normalized_access not in ("viewer", "editor"):
        raise HTTPException(status_code=400, detail="access_level must be 'viewer' or 'editor'")

    target_email = share_in.shared_with_email.lower().strip() if share_in.shared_with_email else None
    target_team = None
    if getattr(share_in, "team_id", None):
        if not file.organization_id:
            raise HTTPException(status_code=400, detail="Team sharing is only available for organization files.")
        target_team = (
            db.query(Team)
            .filter(Team.id == share_in.team_id, Team.organization_id == file.organization_id, Team.is_active == True)
            .first()
        )
        if not target_team:
            raise HTTPException(status_code=404, detail="Target team not found in this organization.")

    target_user_id = None
    if target_email:
        target_user = db.query(User).filter(func.lower(User.email) == target_email).first()
        if target_user:
            target_user_id = target_user.id

    requested_scope = (getattr(share_in, "share_scope", None) or "").strip().lower()
    if target_team is not None:
        resolved_scope = "internal"
    elif requested_scope in ("internal", "external", "link"):
        resolved_scope = requested_scope
    elif file.organization_id and target_email:
        org_member_match = (
            db.query(OrganizationMember)
            .filter(
                OrganizationMember.organization_id == file.organization_id,
                func.lower(OrganizationMember.invited_email) == target_email,
                OrganizationMember.status == "active",
            )
            .first()
        )
        resolved_scope = "internal" if org_member_match else "external"
    elif target_email:
        resolved_scope = "external"
    else:
        resolved_scope = "link"

    share_token = uuid.uuid4().hex
    expires_at = None
    if share_in.expires_in_hours:
        expires_at = datetime.now(timezone.utc) + timedelta(hours=share_in.expires_in_hours)

    permission = FilePermission(
        file_id=file.id,
        shared_with_user_id=target_user_id,
        shared_with_email=target_email,
        created_by_user_id=current_user.id,
        organization_id=file.organization_id,
        team_id=target_team.id if target_team else None,
        access_level=normalized_access,
        share_scope=resolved_scope,
        invitation_status="pending" if (target_email and not target_team) else "accepted",
        share_token=share_token,
        expires_at=expires_at,
        is_revoked=False,
    )
    db.add(permission)

    target_desc = f" -> team:{target_team.name}" if target_team else (f" -> {target_email}" if target_email else "")
    record_event(
        db,
        action="FILE_SHARED",
        details=f"Shared '{file.original_name}' ({resolved_scope}, {normalized_access}{target_desc})",
        user=current_user,
        organization_id=file.organization_id,
        file_id=file.id,
        resource=file.original_name,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(permission)
    _invalidate_dashboard_caches(db, current_user.id, file.organization_id)

    from app.services.audit_service import extract_request_meta
    from app.services.detection_service import evaluate_event_trigger
    from app.services.email_service import send_file_share_invitation_email
    from app.services.notification_service import create_notification

    if target_team is not None:
        team_members = (
            db.query(TeamMember)
            .filter(TeamMember.team_id == target_team.id)
            .all()
        )
        notified_any = False
        for tm in team_members:
            if tm.user_id and tm.user_id != current_user.id:
                create_notification(
                    db,
                    recipient_user_id=tm.user_id,
                    notification_type="FILE_SHARED",
                    severity="INFO",
                    title=f"Team File Shared: '{file.original_name}'",
                    description=f"{current_user.full_name} shared '{file.original_name}' with team '{target_team.name}' ({normalized_access}).",
                    resource=file.original_name,
                )
                notified_any = True
        if not notified_any:
            create_notification(
                db,
                recipient_user_id=current_user.id,
                notification_type="FILE_SHARED",
                severity="INFO",
                title=f"Shared With Team: '{target_team.name}'",
                description=f"Granted {normalized_access} access on '{file.original_name}' to team '{target_team.name}'.",
                resource=file.original_name,
            )
    elif target_user_id:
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
