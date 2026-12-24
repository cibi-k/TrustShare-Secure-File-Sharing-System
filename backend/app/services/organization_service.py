import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional, Tuple

from fastapi import HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import generate_opaque_token, hash_opaque_token
from app.models.file import File
from app.models.folder import Folder
from app.models.organization import Organization, OrganizationMember
from app.models.permission import FilePermission
from app.models.user import User
from app.schemas.organization_schema import (
    OrganizationDetailResponse,
    OrganizationMemberResponse,
    OrganizationSummary,
)
from app.services.audit_service import record_event


VALID_MEMBER_ROLES = ("owner", "manager", "member", "viewer")


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _slugify_org_name(db: Session, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", (name or "organization").lower()).strip("-") or "organization"
    base = base[:120]
    candidate = base
    while db.query(Organization).filter(Organization.slug == candidate).first():
        candidate = f"{base}-{uuid.uuid4().hex[:6]}"
    return candidate


def create_organization_with_owner(
    db: Session,
    *,
    owner_user: User,
    name: str,
    business_email: Optional[str] = None,
    description: Optional[str] = None,
) -> Organization:
    clean_name = (name or "").strip()
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Organization name must be at least 2 characters.",
        )
    clean_biz_email = (business_email or owner_user.email).lower().strip()
    org = Organization(
        name=clean_name,
        slug=_slugify_org_name(db, clean_name),
        business_email=clean_biz_email,
        owner_user_id=owner_user.id,
        description=(description or "").strip()[:500] or None,
        storage_quota_bytes=max(settings.DEFAULT_STORAGE_QUOTA_BYTES, 5 * 1024 * 1024 * 1024),
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(org)
    db.flush()

    owner_member = OrganizationMember(
        organization_id=org.id,
        user_id=owner_user.id,
        invited_email=owner_user.email.lower().strip(),
        member_role="owner",
        status="active",
        invited_by_user_id=owner_user.id,
        joined_at=datetime.now(timezone.utc),
    )
    db.add(owner_member)
    db.commit()
    db.refresh(org)
    return org


def get_primary_organization_membership(
    db: Session,
    user: User,
    organization_id: Optional[str] = None,
) -> Optional[Tuple[Organization, OrganizationMember]]:
    """Returns the user's active Organization and OrganizationMember record, if any."""
    if not user:
        return None
    query = (
        db.query(Organization, OrganizationMember)
        .join(OrganizationMember, Organization.id == OrganizationMember.organization_id)
        .filter(
            OrganizationMember.user_id == user.id,
            OrganizationMember.status == "active",
        )
    )
    if organization_id:
        query = query.filter(Organization.id == organization_id)
    row = query.order_by(OrganizationMember.created_at.asc()).first()
    if row:
        return row[0], row[1]

    # Fallback in case an owned org exists without an explicit member row
    owned_q = db.query(Organization).filter(Organization.owner_user_id == user.id)
    if organization_id:
        owned_q = owned_q.filter(Organization.id == organization_id)
    owned = owned_q.first()
    if owned:
        member = OrganizationMember(
            organization_id=owned.id,
            user_id=user.id,
            invited_email=user.email.lower().strip(),
            member_role="owner",
            status="active",
            invited_by_user_id=user.id,
            joined_at=datetime.now(timezone.utc),
        )
        db.add(member)
        db.commit()
        db.refresh(member)
        return owned, member
    return None


def require_org_membership(
    db: Session,
    *,
    user: User,
    organization_id: Optional[str] = None,
    allowed_roles: Iterable[str] = VALID_MEMBER_ROLES,
    request: Optional[Request] = None,
) -> Tuple[Organization, OrganizationMember]:
    pair = get_primary_organization_membership(db, user, organization_id=organization_id)
    if not pair:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="User attempted organization workspace access without active membership",
            user=user,
            resource=request.url.path if request else "/organizations",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Active organization membership is required for this workspace.",
        )
    org, member = pair
    if not org.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This organization workspace has been suspended by an administrator.",
        )
    if member.member_role not in tuple(allowed_roles):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Organization member role '{member.member_role}' denied access to protected org action",
            user=user,
            organization_id=org.id,
            resource=request.url.path if request else "/organizations",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Organization {member.member_role} role does not have permission for this action.",
        )
    return org, member


def build_organization_summary(db: Session, user: User) -> Optional[OrganizationSummary]:
    pair = get_primary_organization_membership(db, user)
    if not pair:
        return None
    org, member = pair
    return OrganizationSummary(
        id=org.id,
        name=org.name,
        slug=org.slug,
        business_email=org.business_email,
        description=org.description,
        member_role=member.member_role,
        storage_quota_bytes=org.storage_quota_bytes,
        storage_used_bytes=org.storage_used_bytes,
        is_active=bool(org.is_active),
    )


def count_pending_user_invitations(db: Session, user: User) -> tuple[int, int]:
    """Returns (pending_org_invites_count, pending_file_invites_count) for user's email."""
    if not user or not user.email:
        return 0, 0
    clean_email = user.email.lower().strip()
    now = datetime.now(timezone.utc)

    org_rows = (
        db.query(OrganizationMember)
        .filter(
            func.lower(OrganizationMember.invited_email) == clean_email,
            OrganizationMember.status == "pending",
        )
        .all()
    )
    pending_org = sum(1 for m in org_rows if not m.expires_at or _to_utc(m.expires_at) >= now)

    file_rows = (
        db.query(FilePermission)
        .join(File, FilePermission.file_id == File.id)
        .filter(
            File.is_trashed == False,
            FilePermission.is_revoked == False,
            FilePermission.invitation_status == "pending",
            or_(
                FilePermission.shared_with_user_id == user.id,
                func.lower(FilePermission.shared_with_email) == clean_email,
            ),
        )
        .all()
    )
    pending_file = sum(1 for p in file_rows if not p.expires_at or _to_utc(p.expires_at) >= now)
    return pending_org, pending_file


def build_organization_detail(db: Session, org: Organization, member: OrganizationMember) -> OrganizationDetailResponse:
    member_count = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.organization_id == org.id, OrganizationMember.status == "active")
        .count()
    )
    pending_count = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.organization_id == org.id, OrganizationMember.status == "pending")
        .count()
    )
    file_count = (
        db.query(File)
        .filter(File.organization_id == org.id, File.is_trashed == False)
        .count()
    )
    folder_count = (
        db.query(Folder)
        .filter(Folder.organization_id == org.id)
        .count()
    )
    internal_shares = (
        db.query(FilePermission)
        .join(File, FilePermission.file_id == File.id)
        .filter(
            File.organization_id == org.id,
            File.is_trashed == False,
            FilePermission.is_revoked == False,
            FilePermission.share_scope == "internal",
        )
        .count()
    )
    external_shares = (
        db.query(FilePermission)
        .join(File, FilePermission.file_id == File.id)
        .filter(
            File.organization_id == org.id,
            File.is_trashed == False,
            FilePermission.is_revoked == False,
            FilePermission.share_scope != "internal",
        )
        .count()
    )
    return OrganizationDetailResponse(
        id=org.id,
        name=org.name,
        slug=org.slug,
        business_email=org.business_email,
        description=org.description,
        owner_user_id=org.owner_user_id,
        storage_quota_bytes=org.storage_quota_bytes,
        storage_used_bytes=org.storage_used_bytes,
        is_active=bool(org.is_active),
        member_role=member.member_role,
        member_count=member_count,
        pending_invites_count=pending_count,
        file_count=file_count,
        folder_count=folder_count,
        internal_shares_count=internal_shares,
        external_shares_count=external_shares,
        created_at=org.created_at,
        updated_at=org.updated_at,
    )


def create_member_invitation(
    db: Session,
    *,
    org: Organization,
    actor: User,
    email: str,
    member_role: str,
    request: Optional[Request] = None,
) -> tuple[OrganizationMember, str]:
    clean_email = email.lower().strip()
    role_clean = (member_role or "member").lower().strip()
    if role_clean not in ("manager", "member", "viewer"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Member access level must be manager, member, or viewer.",
        )

    existing = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.organization_id == org.id,
            func.lower(OrganizationMember.invited_email) == clean_email,
        )
        .first()
    )
    if existing and existing.status == "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This user is already an active member of the organization.",
        )

    target_user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if target_user and target_user.role.lower() == "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Platform Administrator accounts cannot be added as organization members.",
        )

    raw_token = generate_opaque_token(32)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)

    if existing:
        existing.member_role = role_clean
        existing.status = "pending"
        existing.invite_token_hash = hash_opaque_token(raw_token)
        existing.invited_by_user_id = actor.id
        existing.user_id = target_user.id if target_user else existing.user_id
        existing.expires_at = expires_at
        member_row = existing
    else:
        member_row = OrganizationMember(
            organization_id=org.id,
            user_id=target_user.id if target_user else None,
            invited_email=clean_email,
            member_role=role_clean,
            status="pending",
            invite_token_hash=hash_opaque_token(raw_token),
            invited_by_user_id=actor.id,
            expires_at=expires_at,
        )
    db.add(member_row)
    record_event(
        db,
        action="ORG_MEMBER_INVITED",
        details=f"Invited '{clean_email}' to organization '{org.name}' as {role_clean}",
        user=actor,
        organization_id=org.id,
        resource=clean_email,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(member_row)
    return member_row, raw_token


def serialize_member(db: Session, member: OrganizationMember) -> OrganizationMemberResponse:
    usr = db.query(User).filter(User.id == member.user_id).first() if member.user_id else None
    return OrganizationMemberResponse(
        id=member.id,
        organization_id=member.organization_id,
        user_id=member.user_id,
        invited_email=member.invited_email,
        full_name=usr.full_name if usr else None,
        member_role=member.member_role,
        status=member.status,
        expires_at=member.expires_at,
        joined_at=member.joined_at,
        created_at=member.created_at,
    )
