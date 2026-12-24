from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.redis_client import set_cache
from app.core.security import create_access_token, get_password_hash, hash_opaque_token
from app.models.file import File
from app.models.organization import Organization, OrganizationMember
from app.models.permission import FilePermission
from app.models.user import User
from app.schemas.audit_schema import PaginatedActivityAuditResponse
from app.schemas.organization_schema import (
    OrganizationAdminSummary,
    OrganizationAdminUpdateRequest,
    OrganizationDetailResponse,
    OrganizationInviteAcceptRequest,
    OrganizationInvitePreviewResponse,
    OrganizationMemberInviteRequest,
    OrganizationMemberResponse,
    OrganizationMemberUpdateRequest,
    OrganizationUpdate,
)
from app.services.audit_service import query_activity_audit_logs, record_event
from app.services.auth_service import (
    get_current_user,
    issue_refresh_token,
    require_admin,
    require_not_guest,
    serialize_user_response,
)
from app.services.email_service import send_org_invitation_email, send_security_alert_email
from app.services.notification_service import create_notification, notify_admins
from app.services.organization_service import (
    build_organization_detail,
    create_member_invitation,
    require_org_membership,
    serialize_member,
)

router = APIRouter()


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


@router.get("/me", response_model=OrganizationDetailResponse)
def get_my_organization(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Retrieve active organization profile, member count, file count, and quota metrics."""
    org, member = require_org_membership(db, user=current_user, request=request)
    return build_organization_detail(db, org, member)


@router.patch("/me", response_model=OrganizationDetailResponse)
def update_my_organization(
    org_in: OrganizationUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Update organization profile metadata (Owner or Manager only)."""
    org, member = require_org_membership(
        db,
        user=current_user,
        allowed_roles=("owner", "manager"),
        request=request,
    )
    changes = []
    if org_in.name is not None:
        cleaned = org_in.name.strip()
        if len(cleaned) < 2:
            raise HTTPException(status_code=400, detail="Organization name must be at least 2 characters.")
        if cleaned != org.name:
            changes.append(f"name '{org.name}'->'{cleaned}'")
            org.name = cleaned
    if org_in.business_email is not None:
        cleaned_email = org_in.business_email.lower().strip()
        if cleaned_email != org.business_email:
            changes.append(f"business_email->{cleaned_email}")
            org.business_email = cleaned_email
    if org_in.description is not None:
        cleaned_desc = org_in.description.strip()[:500] or None
        if cleaned_desc != org.description:
            changes.append("description updated")
            org.description = cleaned_desc

    db.add(org)
    record_event(
        db,
        action="ORG_UPDATED",
        details=f"Updated organization '{org.name}' ({', '.join(changes) if changes else 'no changes'})",
        user=current_user,
        organization_id=org.id,
        resource=org.name,
        status="SUCCESS",
        activity_category="SYSTEM",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(org)
    return build_organization_detail(db, org, member)


@router.get("/members", response_model=List[OrganizationMemberResponse])
def list_organization_members(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """List active and pending members inside the current organization workspace."""
    org, _member = require_org_membership(db, user=current_user, request=request)
    rows = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.organization_id == org.id,
            OrganizationMember.status != "revoked",
        )
        .order_by(OrganizationMember.created_at.asc())
        .all()
    )
    return [serialize_member(db, m) for m in rows]


@router.post("/members/invite", response_model=OrganizationMemberResponse, status_code=status.HTTP_201_CREATED)
def invite_organization_member(
    invite_in: OrganizationMemberInviteRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Invite a colleague into the organization workspace (Owner or Manager only)."""
    org, _member = require_org_membership(
        db,
        user=current_user,
        allowed_roles=("owner", "manager"),
        request=request,
    )
    member_row, raw_token = create_member_invitation(
        db,
        org=org,
        actor=current_user,
        email=invite_in.email,
        member_role=invite_in.member_role,
        request=request,
    )
    invited_user = (
        db.query(User).filter(User.id == member_row.user_id).first()
        if member_row.user_id
        else None
    )
    if invited_user:
        create_notification(
            db,
            recipient_user_id=invited_user.id,
            notification_type="ORG_INVITATION",
            severity="INFO",
            title=f"Organization Invitation: {org.name}",
            description=f"{current_user.full_name} invited you to join '{org.name}' as {member_row.member_role}.",
            resource=org.name,
        )
    send_org_invitation_email(
        db,
        recipient_email=member_row.invited_email,
        recipient_user=invited_user,
        organization_name=org.name,
        inviter_name=current_user.full_name,
        member_role=member_row.member_role,
        invite_token=raw_token,
        expires_at=member_row.expires_at,
    )
    return serialize_member(db, member_row)


@router.get("/invitations/mine")
def list_my_organization_invitations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List pending organization membership invitations addressed to the current user's email."""
    now = datetime.now(timezone.utc)
    rows = (
        db.query(OrganizationMember, Organization)
        .join(Organization, OrganizationMember.organization_id == Organization.id)
        .filter(
            func.lower(OrganizationMember.invited_email) == current_user.email.lower().strip(),
            OrganizationMember.status == "pending",
        )
        .order_by(OrganizationMember.created_at.desc())
        .all()
    )
    result = []
    for m, org in rows:
        is_expired = bool(m.expires_at and now > _to_utc(m.expires_at))
        result.append(
            {
                "member_id": m.id,
                "organization_id": org.id,
                "organization_name": org.name,
                "business_email": org.business_email,
                "member_role": m.member_role,
                "status": "expired" if is_expired else m.status,
                "expires_at": m.expires_at.isoformat() if m.expires_at else None,
            }
        )
    return result


@router.post("/invitations/{member_id}/accept-authenticated")
def accept_org_invite_authenticated(
    member_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Authenticated user accepts a pending organization membership invitation addressed to their email."""
    if current_user.role.lower() == "admin":
        raise HTTPException(status_code=403, detail="Platform Admins cannot join organization teams.")
    member_row = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.id == member_id,
            func.lower(OrganizationMember.invited_email) == current_user.email.lower().strip(),
        )
        .first()
    )
    if not member_row or member_row.status == "revoked":
        raise HTTPException(status_code=404, detail="Organization invitation is unavailable or revoked.")
    now = datetime.now(timezone.utc)
    if member_row.expires_at and now > _to_utc(member_row.expires_at):
        raise HTTPException(status_code=410, detail="This organization invitation has expired.")
    org = db.query(Organization).filter(Organization.id == member_row.organization_id).first()
    if not org or not org.is_active:
        raise HTTPException(status_code=403, detail="This organization workspace is inactive.")

    member_row.user_id = current_user.id
    member_row.status = "active"
    member_row.joined_at = now
    member_row.invite_token_hash = None
    if current_user.role.lower() in ("guest", "external"):
        # Upgrade external invitee if explicitly added as internal org member, or preserve User permissions
        current_user.role = "User"
        current_user.account_type = "organization"
        db.add(current_user)
    db.add(member_row)
    record_event(
        db,
        action="ORG_MEMBER_JOINED",
        details=f"Accepted invitation to organization '{org.name}' as {member_row.member_role}",
        user=current_user,
        organization_id=org.id,
        resource=org.name,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()
    return {"message": f"Joined {org.name} as {member_row.member_role}.", "user": serialize_user_response(db, current_user)}


@router.get("/invitations/token/{invite_token}", response_model=OrganizationInvitePreviewResponse)
def preview_org_invitation_token(
    invite_token: str,
    db: Session = Depends(get_db),
):
    """Public metadata lookup for an emailed organization membership invitation token."""
    token_hash = hash_opaque_token(invite_token.strip())
    member_row = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.invite_token_hash == token_hash)
        .first()
    )
    if not member_row:
        raise HTTPException(status_code=404, detail="Organization invitation token is invalid or already used.")
    if member_row.status == "revoked":
        raise HTTPException(status_code=410, detail="This organization invitation was revoked.")
    now = datetime.now(timezone.utc)
    if member_row.expires_at and now > _to_utc(member_row.expires_at):
        raise HTTPException(status_code=410, detail="This organization invitation has expired.")
    org = db.query(Organization).filter(Organization.id == member_row.organization_id).first()
    if not org or not org.is_active:
        raise HTTPException(status_code=404, detail="Organization is unavailable.")
    existing = db.query(User).filter(func.lower(User.email) == member_row.invited_email.lower()).first()
    return OrganizationInvitePreviewResponse(
        organization_id=org.id,
        organization_name=org.name,
        business_email=org.business_email,
        invited_email=member_row.invited_email,
        member_role=member_row.member_role,
        status=member_row.status,
        existing_account=existing is not None,
        expires_at=member_row.expires_at,
    )


@router.post("/invitations/token/{invite_token}/accept")
def accept_org_invitation_by_token(
    invite_token: str,
    body: OrganizationInviteAcceptRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Accept an emailed organization invitation and provision/login the invited member."""
    token_hash = hash_opaque_token(invite_token.strip())
    member_row = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.invite_token_hash == token_hash)
        .first()
    )
    if not member_row:
        raise HTTPException(status_code=404, detail="Organization invitation token is invalid or already used.")
    if member_row.status == "revoked":
        raise HTTPException(status_code=410, detail="This organization invitation was revoked.")
    now = datetime.now(timezone.utc)
    if member_row.expires_at and now > _to_utc(member_row.expires_at):
        raise HTTPException(status_code=410, detail="This organization invitation has expired.")
    org = db.query(Organization).filter(Organization.id == member_row.organization_id).first()
    if not org or not org.is_active:
        raise HTTPException(status_code=403, detail="Organization workspace is inactive.")

    clean_email = member_row.invited_email.lower().strip()
    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if user:
        raise HTTPException(
            status_code=409,
            detail="An account for this email already exists. Please sign in to accept your pending organization invite.",
        )

    if not body.full_name or not body.password:
        raise HTTPException(
            status_code=400,
            detail="Full name and password (min 6 characters) are required to complete onboarding.",
        )

    user = User(
        email=clean_email,
        full_name=body.full_name.strip(),
        hashed_password=get_password_hash(body.password),
        role="User",
        account_type="organization",
        email_verified=True,
        email_verified_at=now,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(user)
    db.flush()

    member_row.user_id = user.id
    member_row.status = "active"
    member_row.joined_at = now
    member_row.invite_token_hash = None
    db.add(member_row)

    record_event(
        db,
        action="ORG_MEMBER_JOINED",
        details=f"Registered and joined organization '{org.name}' as {member_row.member_role}",
        user=user,
        organization_id=org.id,
        resource=org.name,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(user)

    from app.api.v1.endpoints.auth import _set_refresh_cookie

    access_token = create_access_token(subject=user.id)
    refresh_token, _ = issue_refresh_token(db, user_id=user.id)
    _set_refresh_cookie(response, refresh_token)
    set_cache(f"user_session:{user.id}", user.email, expire_seconds=86400)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": serialize_user_response(db, user),
    }


@router.patch("/members/{member_id}", response_model=OrganizationMemberResponse)
def update_organization_member_role(
    member_id: str,
    patch: OrganizationMemberUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Update an organization member's access level (Owner or Manager only)."""
    org, actor_member = require_org_membership(
        db,
        user=current_user,
        allowed_roles=("owner", "manager"),
        request=request,
    )
    target = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == org.id,
            OrganizationMember.status != "revoked",
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Organization member not found.")
    if target.member_role == "owner":
        raise HTTPException(status_code=400, detail="Organization owner role cannot be modified.")

    new_role = (patch.member_role or "").lower().strip()
    if new_role not in ("manager", "member", "viewer"):
        raise HTTPException(status_code=400, detail="Access level must be manager, member, or viewer.")
    if actor_member.member_role != "owner" and (target.member_role == "manager" or new_role == "manager"):
        raise HTTPException(
            status_code=403,
            detail="Only the Organization Owner can assign or modify Manager privileges.",
        )

    old_role = target.member_role
    target.member_role = new_role
    db.add(target)
    record_event(
        db,
        action="PERMISSION_UPDATED",
        details=f"Updated org member '{target.invited_email}' role {old_role}->{new_role}",
        user=current_user,
        organization_id=org.id,
        resource=target.invited_email,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(target)
    if target.user_id:
        create_notification(
            db,
            recipient_user_id=target.user_id,
            notification_type="PERMISSION_CHANGED",
            severity="INFO",
            title=f"Organization Role Updated ({org.name})",
            description=f"{current_user.full_name} updated your access level in '{org.name}' to {new_role}.",
            resource=org.name,
        )
    return serialize_member(db, target)


@router.delete("/members/{member_id}")
def remove_organization_member(
    member_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Revoke/remove an organization member's access (Owner or Manager only)."""
    org, actor_member = require_org_membership(
        db,
        user=current_user,
        allowed_roles=("owner", "manager"),
        request=request,
    )
    target = (
        db.query(OrganizationMember)
        .filter(
            OrganizationMember.id == member_id,
            OrganizationMember.organization_id == org.id,
            OrganizationMember.status != "revoked",
        )
        .first()
    )
    if not target:
        raise HTTPException(status_code=404, detail="Organization member not found.")
    if target.member_role == "owner":
        raise HTTPException(status_code=400, detail="Cannot remove the organization owner.")
    if actor_member.member_role != "owner" and target.member_role == "manager":
        raise HTTPException(status_code=403, detail="Only the Organization Owner can remove a Manager.")

    target.status = "revoked"
    target.invite_token_hash = None
    db.add(target)
    record_event(
        db,
        action="SHARE_REVOKED",
        details=f"Removed '{target.invited_email}' from organization '{org.name}'",
        user=current_user,
        organization_id=org.id,
        resource=target.invited_email,
        status="SUCCESS",
        activity_category="SHARING",
        request=request,
        commit=False,
    )
    db.commit()
    if target.user_id:
        create_notification(
            db,
            recipient_user_id=target.user_id,
            notification_type="SHARE_REVOKED",
            severity="MEDIUM",
            title=f"Removed from Organization: {org.name}",
            description=f"Your membership in '{org.name}' was revoked by {current_user.full_name}.",
            resource=org.name,
        )
    return {"message": f"Removed '{target.invited_email}' from {org.name}."}


@router.get("/activities", response_model=PaginatedActivityAuditResponse)
def list_organization_activities(
    request: Request,
    search: Optional[str] = Query(None, max_length=120),
    activity_type: Optional[str] = Query(None, max_length=50),
    status_filter: Optional[str] = Query(None, alias="status", max_length=20),
    page: int = Query(1, ge=1),
    page_size: int = Query(15, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Organization Owner / Manager scoped activity log for their own organization only."""
    org, _member = require_org_membership(
        db,
        user=current_user,
        allowed_roles=("owner", "manager"),
        request=request,
    )
    return query_activity_audit_logs(
        db,
        scoped_organization_id=org.id,
        scope_label=f"org:{org.slug}",
        search=search,
        action=activity_type,
        status=status_filter,
        page=page,
        page_size=page_size,
    )


@router.get("/admin/all", response_model=List[OrganizationAdminSummary])
def list_all_organizations_admin(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: List all organizations and workspace usage metrics."""
    orgs = db.query(Organization).order_by(Organization.created_at.desc()).all()
    results = []
    for org in orgs:
        owner = db.query(User).filter(User.id == org.owner_user_id).first()
        member_count = (
            db.query(OrganizationMember)
            .filter(OrganizationMember.organization_id == org.id, OrganizationMember.status == "active")
            .count()
        )
        file_count = (
            db.query(File)
            .filter(File.organization_id == org.id, File.is_trashed == False)
            .count()
        )
        active_shares = (
            db.query(FilePermission)
            .join(File, FilePermission.file_id == File.id)
            .filter(File.organization_id == org.id, File.is_trashed == False, FilePermission.is_revoked == False)
            .count()
        )
        results.append(
            OrganizationAdminSummary(
                id=org.id,
                name=org.name,
                slug=org.slug,
                business_email=org.business_email,
                owner_user_id=org.owner_user_id,
                owner_email=owner.email if owner else None,
                owner_name=owner.full_name if owner else None,
                member_count=member_count,
                file_count=file_count,
                active_shares_count=active_shares,
                storage_quota_bytes=org.storage_quota_bytes,
                storage_used_bytes=org.storage_used_bytes,
                is_active=bool(org.is_active),
                created_at=org.created_at,
            )
        )
    return results


@router.patch("/admin/{organization_id}", response_model=OrganizationAdminSummary)
def update_organization_admin(
    organization_id: str,
    patch: OrganizationAdminUpdateRequest,
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Activate/suspend an organization or adjust its storage quota."""
    org = db.query(Organization).filter(Organization.id == organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    changes = []
    if patch.storage_quota_bytes is not None:
        if patch.storage_quota_bytes < org.storage_used_bytes:
            raise HTTPException(
                status_code=400,
                detail="Organization quota cannot be smaller than currently used storage.",
            )
        if patch.storage_quota_bytes != org.storage_quota_bytes:
            changes.append(f"quota->{patch.storage_quota_bytes}B")
            org.storage_quota_bytes = patch.storage_quota_bytes

    if patch.is_active is not None and patch.is_active != org.is_active:
        changes.append("activated" if patch.is_active else "suspended")
        org.is_active = patch.is_active

    db.add(org)
    summary = ", ".join(changes) if changes else "no changes"
    record_event(
        db,
        action="USER_STATUS_CHANGE",
        details=f"Admin '{admin_user.email}' updated organization '{org.name}' ({summary})",
        user=admin_user,
        organization_id=org.id,
        resource=org.name,
        status="SUCCESS",
        activity_category="ADMIN",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(org)

    owner = db.query(User).filter(User.id == org.owner_user_id).first()
    if owner and changes:
        create_notification(
            db,
            recipient_user_id=owner.id,
            notification_type="ADMIN_ALERT",
            severity="MEDIUM" if not org.is_active else "INFO",
            title=f"Organization Status Updated: {org.name}",
            description=f"Platform administrator updated '{org.name}' settings ({summary}).",
            resource=org.name,
        )
        notify_admins(
            db,
            notification_type="ADMIN_ALERT",
            severity="INFO",
            title=f"Organization Updated: {org.name}",
            description=f"Admin '{admin_user.email}' updated '{org.name}' ({summary}).",
            resource=org.name,
            isolated=True,
        )
        send_security_alert_email(
            db,
            user=owner,
            event_title=f"Organization Workspace Updated ({org.name})",
            description=f"A platform administrator updated '{org.name}' ({summary}).",
            severity="MEDIUM" if not org.is_active else "INFO",
            resource=org.name,
            bypass_opt_out=not org.is_active,
        )

    member_count = (
        db.query(OrganizationMember)
        .filter(OrganizationMember.organization_id == org.id, OrganizationMember.status == "active")
        .count()
    )
    file_count = db.query(File).filter(File.organization_id == org.id, File.is_trashed == False).count()
    active_shares = (
        db.query(FilePermission)
        .join(File, FilePermission.file_id == File.id)
        .filter(File.organization_id == org.id, File.is_trashed == False, FilePermission.is_revoked == False)
        .count()
    )
    return OrganizationAdminSummary(
        id=org.id,
        name=org.name,
        slug=org.slug,
        business_email=org.business_email,
        owner_user_id=org.owner_user_id,
        owner_email=owner.email if owner else None,
        owner_name=owner.full_name if owner else None,
        member_count=member_count,
        file_count=file_count,
        active_shares_count=active_shares,
        storage_quota_bytes=org.storage_quota_bytes,
        storage_used_bytes=org.storage_used_bytes,
        is_active=bool(org.is_active),
        created_at=org.created_at,
    )
