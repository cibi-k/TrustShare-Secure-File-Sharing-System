from datetime import datetime, timedelta, timezone
import uuid
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy import update
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    verify_password,
    get_password_hash,
    decode_access_token,
    create_access_token,
    generate_opaque_token,
    hash_opaque_token,
)
from app.core.redis_client import get_cache, set_cache
from app.models.user import User
from app.models.permission import FilePermission
from app.models.revoked_token import RevokedToken
from app.models.refresh_token import RefreshToken
from app.schemas.auth_schema import TokenPayload
from app.schemas.user_schema import UserCreate, UserResponse
from app.services.audit_service import record_event
from app.services.organization_service import (
    build_organization_summary,
    count_pending_user_invitations,
    create_organization_with_owner,
    get_primary_organization_membership,
)

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login-form",
    auto_error=False
)


def is_admin_role(role: str | None) -> bool:
    return (role or "").strip().lower() == "admin"


def is_external_role(role: str | None) -> bool:
    return (role or "").strip().lower() in ("guest", "external")


def resolve_account_type(user: User, has_active_org: bool = False) -> str:
    r = (user.role or "").strip().lower()
    if r == "admin":
        return "admin"
    if r in ("guest", "external"):
        return "external"
    if r == "organization":
        return "organization"
    stored = (getattr(user, "account_type", None) or "").strip().lower()
    if stored in ("individual", "organization", "external", "admin"):
        return stored
    return "organization" if has_active_org else "individual"


def serialize_user_response(db: Session, user: User) -> UserResponse:
    org_summary = build_organization_summary(db, user)
    pending_org, pending_file = count_pending_user_invitations(db, user)
    acc_type = resolve_account_type(user, has_active_org=org_summary is not None)
    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        account_type=acc_type,
        auth_provider=getattr(user, "auth_provider", "local") or "local",
        google_linked=user.google_linked,
        has_password=user.has_password,
        email_verified=bool(getattr(user, "email_verified", False)),
        email_verified_at=getattr(user, "email_verified_at", None),
        email_notifications_enabled=bool(getattr(user, "email_notifications_enabled", True)),
        storage_quota_bytes=user.storage_quota_bytes,
        storage_used_bytes=user.storage_used_bytes,
        is_active=bool(user.is_active),
        organization=org_summary,
        pending_org_invites_count=pending_org,
        pending_file_invites_count=pending_file,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def validate_login_portal(
    db: Session,
    *,
    user: User,
    login_portal: str | None,
    request: Request | None = None,
) -> None:
    """
    Validates that the selected login experience matches the user's true DB privileges.
    Selecting a portal NEVER elevates or assigns privileges.
    """
    portal = (login_portal or "").strip().lower()
    if not portal:
        return
    if portal not in ("user", "individual", "organization", "external", "admin"):
        raise HTTPException(status_code=400, detail="Unsupported account login portal.")

    admin_account = is_admin_role(user.role)
    external_account = is_external_role(user.role)
    org_account = (user.role or "").strip().lower() == "organization"
    org_pair = get_primary_organization_membership(db, user)

    denied_reason = None
    if portal == "admin" and not admin_account:
        denied_reason = "Access denied: this account does not have Administrator privileges. Select User to open your file workspace."
    elif portal == "user" and admin_account:
        denied_reason = "This account has Administrator privileges. Select the Administrator card to sign in."
    elif portal == "user":
        if org_account and org_pair and not org_pair[0].is_active:
            denied_reason = "This organization workspace is currently suspended. Contact a platform administrator."
    elif portal != "admin" and admin_account:
        denied_reason = "Administrator accounts must sign in using the Administrator role option."
    elif portal == "organization":
        if external_account:
            denied_reason = "External collaborator accounts must sign in through the External User portal."
        elif not org_account and not org_pair:
            denied_reason = "This account is not associated with an Organization workspace. Sign in via Individual User or register an Organization."
        elif org_pair and not org_pair[0].is_active:
            denied_reason = "This organization workspace is currently suspended. Contact a platform administrator."
    elif portal == "external" and not external_account:
        denied_reason = "Full workspace accounts should sign in via the Individual User or Organization portal."
    elif portal == "individual":
        if external_account:
            denied_reason = "External collaborator accounts must sign in through the External User portal."
        elif org_account:
            denied_reason = "Organization accounts must sign in through the Organization workspace portal."

    if denied_reason:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Portal mismatch on '{portal}' login portal for role '{user.role}' ({user.email})",
            user=user,
            resource=f"/api/v1/auth/login:{portal}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=denied_reason)

def get_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == email.lower().strip()).first()

def get_user_by_id(db: Session, user_id: str) -> User | None:
    return db.query(User).filter(User.id == user_id).first()

def create_user(
    db: Session,
    user_in: UserCreate,
    request: Request | None = None,
    allow_privileged_role: bool = False,
) -> User:
    requested_type = (getattr(user_in, "account_type", None) or "").strip().lower()
    role_normalized = (user_in.role or "User").strip().capitalize()

    if (role_normalized == "Admin" or requested_type == "admin") and not allow_privileged_role:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked public Admin self-registration attempt for '{user_in.email.lower().strip()}'",
            username=user_in.email.lower().strip(),
            resource="/api/v1/auth/register",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Self-registration with the Admin role is not permitted.",
        )

    if requested_type == "organization" or role_normalized == "Organization":
        org_name = (getattr(user_in, "organization_name", None) or "").strip()
        if len(org_name) < 2:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Organization name (minimum 2 characters) is required for Organization registration.",
            )
        final_role = "Organization"
        final_account_type = "organization"
    elif requested_type == "external" or role_normalized in ("External", "Guest"):
        final_role = "Guest" if role_normalized == "Guest" and requested_type != "external" else "External"
        final_account_type = "external"
    elif allow_privileged_role and role_normalized == "Admin":
        final_role = "Admin"
        final_account_type = "admin"
    else:
        final_role = "User"
        final_account_type = "individual"

    user = User(
        email=user_in.email.lower().strip(),
        full_name=user_in.full_name.strip(),
        hashed_password=get_password_hash(user_in.password),
        role=final_role,
        account_type=final_account_type,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    created_org = None
    if final_account_type == "organization":
        created_org = create_organization_with_owner(
            db,
            owner_user=user,
            name=user_in.organization_name,
            business_email=getattr(user_in, "business_email", None),
            description=getattr(user_in, "organization_description", None),
        )

    record_event(
        db,
        action="REGISTER",
        details=(
            f"Registered {final_account_type} account '{user.email}' (Role: {user.role})"
            + (f" + Organization '{created_org.name}'" if created_org else "")
        ),
        user=user,
        organization_id=created_org.id if created_org else None,
        resource=created_org.name if created_org else user.email,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )

    from app.services.notification_service import create_notification
    from app.services.email_service import send_verification_email

    create_notification(
        db,
        recipient_user_id=user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="INFO",
        title="Welcome to TrustShare",
        description=(
            f"Your Organization workspace '{created_org.name}' is ready."
            if created_org
            else f"Your {user.role} account '{user.email}' was created and secured cleanly."
        ),
        resource=created_org.name if created_org else user.email,
    )
    send_verification_email(db, user=user)

    return user


def register_external_from_invite(
    db: Session,
    *,
    share_token: str,
    full_name: str,
    password: str,
    request: Request | None = None,
) -> tuple[User, FilePermission]:
    """Completes External User account onboarding directly from a valid email share invitation."""
    permission = db.query(FilePermission).filter(FilePermission.share_token == share_token.strip()).first()
    if not permission:
        raise HTTPException(status_code=404, detail="Share invitation link is invalid or unavailable.")
    if permission.is_revoked:
        raise HTTPException(status_code=410, detail="This share invitation was revoked by the sender.")
    now = datetime.now(timezone.utc)
    if permission.expires_at and now > _to_utc(permission.expires_at):
        raise HTTPException(status_code=410, detail="This share invitation has expired.")
    if not permission.shared_with_email:
        raise HTTPException(
            status_code=400,
            detail="Only email-addressed invitations can complete direct External account setup.",
        )

    clean_email = permission.shared_with_email.lower().strip()
    existing = get_user_by_email(db, clean_email)
    if existing:
        raise HTTPException(
            status_code=409,
            detail="An account for this invited email already exists. Please sign in to accept the invitation.",
        )

    user = User(
        email=clean_email,
        full_name=full_name.strip(),
        hashed_password=get_password_hash(password),
        role="External",
        account_type="external",
        email_verified=True,
        email_verified_at=now,
        storage_quota_bytes=0,
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(user)
    db.flush()

    permission.shared_with_user_id = user.id
    permission.invitation_status = "accepted"
    db.add(permission)

    # Also bind any other pending invitations targeted to this exact email
    (
        db.query(FilePermission)
        .filter(
            FilePermission.shared_with_email == clean_email,
            FilePermission.shared_with_user_id.is_(None),
        )
        .update({"shared_with_user_id": user.id}, synchronize_session=False)
    )

    record_event(
        db,
        action="REGISTER",
        details=f"Registered External collaborator account '{user.email}' from share invitation",
        user=user,
        organization_id=getattr(permission, "organization_id", None),
        file_id=permission.file_id,
        resource=user.email,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(user)
    db.refresh(permission)

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=user.id,
        notification_type="FILE_SHARED",
        severity="INFO",
        title="External Collaboration Ready",
        description="Your invitation was accepted. Shared files are ready in your Shared With Me workspace.",
        resource=user.email,
    )
    return user, permission

def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(db, email)
    if not user or not user.hashed_password:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


def authenticate_or_provision_google_user(
    db: Session,
    *,
    google_claims: dict,
    request: Request | None = None,
    provision_if_missing: bool = True,
    login_portal: str | None = None,
) -> tuple[User | None, bool]:
    """
    Authenticates via verified Google `sub` or provisions a new non-privileged User account.
    When `provision_if_missing=False`, returns `(None, False)` for unprovisioned verified Google users
    so the caller can trigger explicit account-type onboarding (Individual vs Organization).
    NEVER auto-links an unlinked existing email/password account based solely on email equality.
    """
    google_sub = google_claims["sub"]
    google_email = google_claims["email"].lower().strip()
    google_name = google_claims["name"].strip()

    user = db.query(User).filter(User.google_sub == google_sub).first()
    if user:
        if not user.is_active:
            record_event(
                db,
                action="LOGIN_FAILED",
                details=f"Blocked Google sign-in for deactivated account '{user.email}'",
                user=user,
                resource="/api/v1/auth/google",
                status="FAILURE",
                activity_category="AUTH",
                request=request,
                isolated=True,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is deactivated. Contact an administrator.",
            )
        if not user.email_verified:
            user.email_verified = True
            user.email_verified_at = datetime.now(timezone.utc)
            db.add(user)
            db.commit()
            db.refresh(user)
        record_event(
            db,
            action="LOGIN_SUCCESS",
            details=f"Successful Google OAuth login as {user.role}",
            user=user,
            resource="/api/v1/auth/google",
            status="SUCCESS",
            activity_category="AUTH",
            request=request,
        )
        return user, False

    # Prevent account takeover: never auto-link an existing local user merely by matching email
    email_collision = get_user_by_email(db, google_email)
    if email_collision:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked automatic Google account linking for unlinked existing account '{google_email}'",
            user=email_collision,
            username=google_email,
            resource="/api/v1/auth/google",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Sign in with your password first and explicitly link Google in Settings.",
        )

    if (login_portal or "").strip().lower() == "admin":
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked unlinked Google sign-in on restricted Admin login for '{google_email}'",
            username=google_email,
            resource="/api/v1/auth/google",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Google Sign-In cannot create or access unlinked Administrator accounts.",
        )

    if not provision_if_missing:
        return None, False

    # Legacy/direct provisioning path strictly assigns non-privileged Individual ('User') role
    now = datetime.now(timezone.utc)
    new_user = User(
        email=google_email,
        full_name=google_name,
        hashed_password=None,
        role="User",
        account_type="individual",
        google_sub=google_sub,
        auth_provider="google",
        email_verified=True,
        email_verified_at=now,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    record_event(
        db,
        action="REGISTER",
        details=f"Provisioned Google OAuth account '{new_user.email}' (Role: {new_user.role})",
        user=new_user,
        resource=new_user.email,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )
    record_event(
        db,
        action="LOGIN_SUCCESS",
        details=f"Initial Google OAuth login as {new_user.role}",
        user=new_user,
        resource="/api/v1/auth/google",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=new_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="INFO",
        title="Welcome to TrustShare",
        description=f"Your TrustShare workspace '{new_user.email}' was created via Google Sign-In.",
        resource=new_user.email,
    )
    return new_user, True


def complete_google_onboarding(
    db: Session,
    *,
    google_claims: dict,
    account_type: str,
    full_name: str | None = None,
    organization_name: str | None = None,
    business_email: str | None = None,
    organization_description: str | None = None,
    request: Request | None = None,
) -> User:
    """Completes explicit account creation (Individual or Organization) for a first-time Google Sign-In user."""
    normalized_type = (account_type or "").strip().lower()
    google_sub = google_claims["sub"]
    google_email = google_claims["email"].lower().strip()
    resolved_name = (full_name or google_claims["name"] or "").strip()
    if len(resolved_name) < 2:
        resolved_name = google_email.split("@", 1)[0][:80]

    if normalized_type in ("admin", "administrator"):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked Admin provisioning via Google onboarding for '{google_email}'",
            username=google_email,
            resource="/api/v1/auth/google/complete-onboarding",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts cannot be created via public onboarding or Google Sign-In.",
        )

    if normalized_type == "external":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="External users join TrustShare exclusively through an email share invitation link.",
        )

    if normalized_type not in ("individual", "organization"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Account type must be 'individual' or 'organization'.",
        )

    clean_org_name = (organization_name or "").strip()
    if normalized_type == "organization" and len(clean_org_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Organization name (minimum 2 characters) is required for Organization onboarding.",
        )

    if db.query(User).filter(User.google_sub == google_sub).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Google identity already has a TrustShare account. Please sign in directly.",
        )

    if get_user_by_email(db, google_email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Sign in with your password first and link Google in Settings.",
        )

    now = datetime.now(timezone.utc)
    final_role = "Organization" if normalized_type == "organization" else "User"
    new_user = User(
        email=google_email,
        full_name=resolved_name,
        hashed_password=None,
        role=final_role,
        account_type=normalized_type,
        google_sub=google_sub,
        auth_provider="google",
        email_verified=True,
        email_verified_at=now,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(new_user)
    db.flush()

    from app.services.google_oauth_service import consume_google_onboarding_token

    consume_google_onboarding_token(
        db=db,
        jti=google_claims["jti"],
        user_id=new_user.id,
        commit=False,
    )
    db.commit()
    db.refresh(new_user)

    created_org = None
    if normalized_type == "organization":
        created_org = create_organization_with_owner(
            db,
            owner_user=new_user,
            name=clean_org_name,
            business_email=business_email or google_email,
            description=organization_description,
        )

    record_event(
        db,
        action="REGISTER",
        details=(
            f"Completed Google onboarding as {normalized_type} '{new_user.email}' (Role: {new_user.role})"
            + (f" + Organization '{created_org.name}'" if created_org else "")
        ),
        user=new_user,
        organization_id=created_org.id if created_org else None,
        resource=created_org.name if created_org else new_user.email,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )
    record_event(
        db,
        action="LOGIN_SUCCESS",
        details=f"Initial Google OAuth login after onboarding as {new_user.role}",
        user=new_user,
        organization_id=created_org.id if created_org else None,
        resource="/api/v1/auth/google/complete-onboarding",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=new_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="INFO",
        title="Welcome to TrustShare",
        description=(
            f"Your Organization workspace '{created_org.name}' was created via Google Sign-In."
            if created_org
            else f"Your Individual TrustShare vault '{new_user.email}' was created via Google Sign-In."
        ),
        resource=created_org.name if created_org else new_user.email,
    )
    return new_user


def link_google_identity_to_user(
    db: Session,
    *,
    current_user: User,
    google_claims: dict,
    request: Request | None = None,
) -> User:
    """Explicitly binds a verified Google `sub` to an already authenticated TrustShare user."""
    google_sub = google_claims["sub"]
    google_email = google_claims["email"].lower().strip()

    if google_email != current_user.email.lower().strip():
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked mismatched Google email link attempt ('{google_email}' vs '{current_user.email}')",
            user=current_user,
            resource="/api/v1/auth/google/link",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account email must match your signed-in TrustShare account email.",
        )

    other_user = db.query(User).filter(User.google_sub == google_sub, User.id != current_user.id).first()
    if other_user:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked linking duplicate Google identity already assigned to another account",
            user=current_user,
            resource="/api/v1/auth/google/link",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Google identity is already linked to another TrustShare account.",
        )

    if current_user.google_sub and current_user.google_sub != google_sub:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A different Google identity is already linked to this account. Unlink it first.",
        )

    current_user.google_sub = google_sub
    current_user.auth_provider = "both" if current_user.hashed_password else "google"
    if not current_user.email_verified:
        current_user.email_verified = True
        current_user.email_verified_at = datetime.now(timezone.utc)
    db.add(current_user)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Linked Google OAuth identity to '{current_user.email}' ({current_user.auth_provider})",
        user=current_user,
        resource="/api/v1/auth/google/link",
        status="SUCCESS",
        activity_category="SECURITY",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(current_user)

    from app.services.notification_service import create_notification
    from app.services.email_service import send_security_alert_email

    create_notification(
        db,
        recipient_user_id=current_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="MEDIUM",
        title="Google Account Linked",
        description="Your Google identity was explicitly verified and linked to your TrustShare account.",
        resource=current_user.email,
    )
    send_security_alert_email(
        db,
        user=current_user,
        event_title="Google Account Linked",
        description="Your Google identity was explicitly verified and linked to your TrustShare profile.",
        severity="MEDIUM",
        resource=current_user.email,
    )
    return current_user


def unlink_google_identity_from_user(
    db: Session,
    *,
    current_user: User,
    request: Request | None = None,
) -> User:
    if not current_user.google_sub:
        raise HTTPException(status_code=400, detail="No Google identity is linked to this account.")
    if not current_user.hashed_password:
        raise HTTPException(
            status_code=400,
            detail="Google-only accounts cannot unlink Google sign-in without a local password.",
        )

    current_user.google_sub = None
    current_user.auth_provider = "local"
    db.add(current_user)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Unlinked Google OAuth identity from '{current_user.email}'",
        user=current_user,
        resource="/api/v1/auth/google/unlink",
        status="SUCCESS",
        activity_category="SECURITY",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(current_user)
    from app.services.email_service import send_security_alert_email

    send_security_alert_email(
        db,
        user=current_user,
        event_title="Google Account Unlinked",
        description="Google Sign-In was unlinked from your TrustShare account. Local password authentication remains active.",
        severity="MEDIUM",
        resource=current_user.email,
    )
    return current_user


def is_token_revoked(db: Session, jti: str | None) -> bool:
    if not jti:
        return False
    if get_cache(f"revoked_token:{jti}"):
        return True
    return db.query(RevokedToken).filter(RevokedToken.jti == jti).first() is not None


def revoke_token(db: Session, token: str, user_id: str) -> None:
    try:
        payload = decode_access_token(token)
        jti = payload.get("jti")
    except JWTError:
        jti = None
    if not jti:
        return

    set_cache(f"revoked_token:{jti}", "1", expire_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60)
    if not db.query(RevokedToken).filter(RevokedToken.jti == jti).first():
        db.add(RevokedToken(jti=jti, user_id=user_id))
        db.commit()


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def issue_refresh_token(
    db: Session,
    *,
    user_id: str,
    family_id: str | None = None,
) -> tuple[str, RefreshToken]:
    """Issues a persisted single-use refresh token bound to a token family."""
    raw_token = generate_opaque_token(48)
    row = RefreshToken(
        user_id=user_id,
        token_hash=hash_opaque_token(raw_token),
        family_id=family_id or uuid.uuid4().hex,
        jti=uuid.uuid4().hex,
        is_revoked=False,
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return raw_token, row


def rotate_refresh_token(
    db: Session,
    *,
    raw_refresh_token: str,
    request: Request | None = None,
) -> tuple[str, str, User]:
    """
    Atomically validates and rotates a single-use refresh token using row-level locking
    (SELECT ... FOR UPDATE) + conditional UPDATE, revoking the full family on reuse.
    """
    token_hash = hash_opaque_token(raw_refresh_token)
    existing = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == token_hash)
        .with_for_update()
        .first()
    )
    if not existing:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Rejected unknown refresh token",
            resource="/api/v1/auth/refresh",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    now = datetime.now(timezone.utc)
    if existing.is_revoked:
        # Refresh token reuse detected — revoke entire family immediately
        db.query(RefreshToken).filter(
            RefreshToken.family_id == existing.family_id,
            RefreshToken.is_revoked == False,
        ).update({"is_revoked": True, "revoked_at": now}, synchronize_session=False)
        db.commit()
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Detected revoked refresh token reuse; revoked entire token family",
            user_id=existing.user_id,
            resource="/api/v1/auth/refresh",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token was already used or revoked. Please sign in again.",
        )

    if now > _to_utc(existing.expires_at):
        existing.is_revoked = True
        existing.revoked_at = now
        db.add(existing)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired. Please sign in again.",
        )

    user = get_user_by_id(db, existing.user_id)
    if not user or not user.is_active:
        existing.is_revoked = True
        existing.revoked_at = now
        db.add(existing)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated or unavailable.",
        )

    new_raw_refresh = generate_opaque_token(48)
    new_jti = uuid.uuid4().hex
    consumed = db.execute(
        update(RefreshToken)
        .where(RefreshToken.id == existing.id, RefreshToken.is_revoked == False)
        .values(is_revoked=True, revoked_at=now, replaced_by_jti=new_jti)
    )
    if getattr(consumed, "rowcount", 0) != 1:
        db.query(RefreshToken).filter(
            RefreshToken.family_id == existing.family_id,
            RefreshToken.is_revoked == False,
        ).update({"is_revoked": True, "revoked_at": now}, synchronize_session=False)
        db.commit()
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Blocked concurrent duplicate refresh rotation attempt; revoked token family",
            user_id=existing.user_id,
            resource="/api/v1/auth/refresh",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token conflict detected. Please sign in again.",
        )

    replacement = RefreshToken(
        user_id=user.id,
        token_hash=hash_opaque_token(new_raw_refresh),
        family_id=existing.family_id,
        jti=new_jti,
        is_revoked=False,
        expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(replacement)
    db.commit()

    new_access = create_access_token(subject=user.id)
    set_cache(f"user_session:{user.id}", user.email, expire_seconds=86400)
    return new_access, new_raw_refresh, user


def revoke_refresh_token(db: Session, raw_refresh_token: str | None) -> bool:
    if not raw_refresh_token:
        return False
    token_hash = hash_opaque_token(raw_refresh_token)
    row = db.query(RefreshToken).filter(RefreshToken.token_hash == token_hash).first()
    if not row or row.is_revoked:
        return False
    row.is_revoked = True
    row.revoked_at = datetime.now(timezone.utc)
    db.add(row)
    db.commit()
    return True


def revoke_all_user_refresh_tokens(db: Session, user_id: str, commit: bool = True) -> int:
    now = datetime.now(timezone.utc)
    updated = (
        db.query(RefreshToken)
        .filter(RefreshToken.user_id == user_id, RefreshToken.is_revoked == False)
        .update({"is_revoked": True, "revoked_at": now}, synchronize_session=False)
    )
    if commit:
        db.commit()
    return int(updated or 0)


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
    token: str = Depends(oauth2_scheme)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials or session expired",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise credentials_exception
    try:
        payload = decode_access_token(token)
        user_id: str = payload.get("sub")
        jti: str | None = payload.get("jti")
        if user_id is None:
            record_event(
                db,
                action="UNAUTHORIZED_ACCESS",
                details="Rejected authentication token missing subject claim",
                resource=request.url.path if request else "/auth",
                status="DENIED",
                activity_category="SECURITY",
                request=request,
                isolated=True,
            )
            raise credentials_exception
        if is_token_revoked(db, jti):
            record_event(
                db,
                action="UNAUTHORIZED_ACCESS",
                details="Blocked access with revoked session token",
                user_id=user_id,
                resource=request.url.path if request else "/auth",
                status="DENIED",
                activity_category="SECURITY",
                request=request,
                isolated=True,
            )
            raise credentials_exception
        token_data = TokenPayload(sub=user_id)
    except JWTError:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Rejected invalid or expired JWT bearer token",
            resource=request.url.path if request else "/auth",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise credentials_exception

    user = get_user_by_id(db, token_data.sub)
    if user is None:
        raise credentials_exception
    if not user.is_active:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Deactivated account attempted authenticated API request",
            user=user,
            resource=request.url.path if request else "/auth",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=403, detail="Account is deactivated")
    return user

def require_admin(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """RBAC Guard: Restricts endpoint to Admin accounts only."""
    if current_user.role.lower() != "admin":
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Non-admin user ({current_user.role}) denied access to admin resource",
            user=current_user,
            resource=request.url.path if request else "/admin",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative privileges required"
        )
    return current_user

def require_not_guest(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """RBAC Guard: Prevents External / Guest collaborators from writing or deleting workspace assets."""
    if is_external_role(current_user.role):
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"External/Guest collaborator ({current_user.role}) attempted protected write/delete operation",
            user=current_user,
            resource=request.url.path if request else "/files",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="External collaborator accounts have invitation-scoped access only. Upload and modification privileges are restricted."
        )
    return current_user
