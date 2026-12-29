from datetime import datetime, timezone
import time
import threading
from collections import defaultdict, deque
from fastapi import APIRouter, Body, Depends, HTTPException, Response, status, Request, Query
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List, Optional, Union
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_password_hash,
    get_trusted_client_ip,
    verify_cookie_csrf_origin,
    verify_password,
)
from app.core.mongodb import get_mongo_audit_logs, check_mongodb_connection
from app.core.redis_client import set_cache, delete_cache, get_redis_client, mark_redis_unavailable
from app.schemas.auth_schema import (
    EmailPreferencesUpdate,
    ForgotPasswordRequest,
    GoogleAuthRequest,
    GoogleChallengeResponse,
    GoogleOnboardingCompleteRequest,
    GoogleOnboardingRequiredResponse,
    LoginRequest,
    LogoutRequest,
    RefreshTokenRequest,
    ResetPasswordRequest,
    Token,
    VerifyEmailRequest,
)
from app.schemas.user_schema import (
    AdminUserUpdate,
    ExternalInviteRegisterRequest,
    PasswordChangeRequest,
    UserCreate,
    UserProfileUpdate,
    UserResponse,
)
from app.models.audit import AuditLog
from app.models.user import User
from app.services.audit_service import expand_action_filter, record_event
from app.services.auth_service import (
    authenticate_or_provision_google_user,
    authenticate_user,
    complete_google_onboarding,
    create_user,
    get_user_by_email,
    get_user_by_id,
    get_current_user,
    issue_refresh_token,
    link_google_identity_to_user,
    oauth2_scheme,
    register_external_from_invite,
    require_admin,
    require_not_guest,
    revoke_all_user_refresh_tokens,
    revoke_refresh_token,
    revoke_token,
    rotate_refresh_token,
    serialize_user_response,
    unlink_google_identity_from_user,
    validate_login_portal,
)
from app.services.email_service import (
    consume_email_token,
    send_password_reset_email,
    send_security_alert_email,
    send_verification_email,
)
from app.services.google_oauth_service import (
    issue_google_oauth_challenge,
    issue_google_onboarding_token,
    verify_google_id_token,
    verify_google_onboarding_token,
)

router = APIRouter()

_rate_lock = threading.Lock()
_failed_login_attempts: dict[str, deque] = defaultdict(deque)
_email_action_attempts: dict[str, deque] = defaultdict(deque)


def _enforce_email_rate_limit(client_key: str) -> None:
    """Rate limit verification resends and password-reset endpoints via Redis or memory fallback."""
    window = settings.EMAIL_RATE_LIMIT_WINDOW_SECONDS
    limit = settings.EMAIL_RATE_LIMIT_MAX_ATTEMPTS
    redis_key = f"email_rl:{client_key}"
    try:
        r = get_redis_client()
        if r is not None:
            current = r.get(redis_key)
            if current is not None and int(current) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many email requests. Please wait a few minutes before retrying.",
                )
            pipe = r.pipeline()
            pipe.incr(redis_key)
            pipe.expire(redis_key, window)
            pipe.execute()
            return
    except HTTPException:
        raise
    except Exception:
        mark_redis_unavailable()

    now = time.monotonic()
    with _rate_lock:
        q = _email_action_attempts[client_key]
        while q and (now - q[0]) > window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many email requests. Please wait a few minutes before retrying.",
            )
        q.append(now)


class UserStatusUpdate(BaseModel):
    is_active: bool


def _set_refresh_cookie(response: Response, raw_refresh_token: str) -> None:
    response.set_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        value=raw_refresh_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path=settings.REFRESH_COOKIE_PATH,
        domain=settings.REFRESH_COOKIE_DOMAIN or None,
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.REFRESH_COOKIE_NAME,
        path=settings.REFRESH_COOKIE_PATH,
        domain=settings.REFRESH_COOKIE_DOMAIN or None,
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )


def _check_and_record_login_failure(client_key: str, increment: bool = False) -> None:
    """Enforce brute-force login rate limits via Redis or thread-safe memory fallback."""
    window = settings.LOGIN_RATE_LIMIT_WINDOW_SECONDS
    limit = settings.LOGIN_RATE_LIMIT_MAX_ATTEMPTS

    try:
        r = get_redis_client()
        if r is not None:
            redis_key = f"login_fail:{client_key}"
            current = int(r.get(redis_key) or 0)
            if current >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many failed login attempts. Please wait a minute and try again.",
                )
            if increment:
                pipe = r.pipeline()
                pipe.incr(redis_key)
                pipe.expire(redis_key, window)
                pipe.execute()
            return
    except HTTPException:
        raise
    except Exception:
        mark_redis_unavailable()

    now = time.monotonic()
    with _rate_lock:
        q = _failed_login_attempts[client_key]
        while q and (now - q[0]) > window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please wait a minute and try again.",
            )
        if increment:
            q.append(now)


def _clear_login_failures(client_key: str) -> None:
    try:
        r = get_redis_client()
        if r is not None:
            r.delete(f"login_fail:{client_key}")
    except Exception:
        pass
    with _rate_lock:
        _failed_login_attempts.pop(client_key, None)


@router.get("/demo-accounts")
def get_demo_accounts_status(db: Session = Depends(get_db)):
    """
    Expose honest availability & instructions for mentor demonstration accounts.
    Inspects actual database records; never auto-provisions privileged users or exposes Admin passwords.
    """
    if not settings.is_demo_mode_enabled:
        return {
            "demo_mode": False,
            "environment": settings.ENVIRONMENT,
            "accounts": [],
        }

    from app.services.organization_service import get_primary_organization_membership
    from app.services.auth_service import is_admin_role, is_external_role

    dev_defaults = (not settings.is_production) and settings.allow_demo_seeding
    can_expose_non_admin_pw = dev_defaults or bool(settings.DEMO_EXPOSE_PASSWORDS)

    specs = [
        {
            "role_key": "individual",
            "label": "User",
            "login_portal": "individual",
            "description": "Personal vault with folder hierarchy, file sharing, starred files, and storage tracking.",
            "email": (settings.DEMO_USER_EMAIL or ("intern@trustshare.io" if dev_defaults else "")).strip().lower() or None,
            "candidate_pw": settings.DEMO_USER_PASSWORD or ("UserPassword123!" if dev_defaults else None),
            "allow_pw_expose": can_expose_non_admin_pw,
            "missing_hint": "Individual demo user is not provisioned in this environment.",
            "no_pw_hint": "Enter your provisioned Individual User password or continue with Google.",
        },
        {
            "role_key": "organization",
            "label": "Organization",
            "login_portal": "organization",
            "description": "Company workspace with teams, team roles, member invitations, shared folders, and org audit logs.",
            "email": (settings.DEMO_ORG_EMAIL or ("org.demo@trustshare.io" if dev_defaults else "")).strip().lower() or None,
            "candidate_pw": settings.DEMO_ORG_PASSWORD or ("OrgPassword123!" if dev_defaults else None),
            "allow_pw_expose": can_expose_non_admin_pw,
            "missing_hint": "Organization demo workspace is not provisioned in this environment.",
            "no_pw_hint": "Enter your Organization workspace owner password.",
        },
        {
            "role_key": "external",
            "label": "External User",
            "login_portal": "external",
            "description": "Collaborator sandbox scoped strictly to invited and authorized shared files.",
            "email": (settings.DEMO_EXTERNAL_EMAIL or ("guest@trustshare.io" if dev_defaults else "")).strip().lower() or None,
            "candidate_pw": settings.DEMO_EXTERNAL_PASSWORD or ("GuestPassword123!" if dev_defaults else None),
            "allow_pw_expose": can_expose_non_admin_pw,
            "missing_hint": "External collaborator demo account is not provisioned in this environment.",
            "no_pw_hint": "Accept a share invitation email or sign in with your external collaborator password.",
        },
        {
            "role_key": "admin",
            "label": "Administrator",
            "login_portal": "admin",
            "description": "Platform governance console for users, permissions, security monitoring, and system audit logs.",
            "email": (settings.DEMO_ADMIN_EMAIL or ("admin@trustshare.io" if dev_defaults else "")).strip().lower() or None,
            "candidate_pw": None,  # Security rule: NEVER expose administrator password via public endpoint
            "allow_pw_expose": False,
            "missing_hint": "Administrator demo account is not provisioned in this environment.",
            "no_pw_hint": "Administrator password is hidden for security. Use your authorized mentor/admin credential.",
        },
    ]

    results = []
    for spec in specs:
        email = spec["email"]
        user = get_user_by_email(db, email) if email else None
        is_ready = False
        if user and user.is_active:
            rk = spec["role_key"]
            if rk == "admin":
                is_ready = is_admin_role(user.role)
            elif rk == "external":
                is_ready = is_external_role(user.role)
            elif rk == "organization":
                is_ready = ((user.role or "").strip().lower() == "organization") or (
                    get_primary_organization_membership(db, user) is not None
                )
            else:
                is_ready = (not is_admin_role(user.role)) and (not is_external_role(user.role)) and (
                    (user.role or "").strip().lower() != "organization"
                )

        verified_pw = None
        if is_ready and spec["allow_pw_expose"] and spec["candidate_pw"] and user and user.hashed_password:
            try:
                if verify_password(spec["candidate_pw"], user.hashed_password):
                    verified_pw = spec["candidate_pw"]
            except Exception:
                verified_pw = None

        results.append(
            {
                "role_key": spec["role_key"],
                "label": spec["label"],
                "login_portal": spec["login_portal"],
                "description": spec["description"],
                "email": user.email if (is_ready and user) else email,
                "password": verified_pw,
                "available": bool(is_ready),
                "status_label": "Available" if is_ready else "Unavailable",
                "access_instructions": (
                    "Select this role to pre-fill email and test workspace sign-in."
                    if (is_ready and verified_pw)
                    else (spec["no_pw_hint"] if is_ready else spec["missing_hint"])
                ),
            }
        )

    return {
        "demo_mode": True,
        "environment": settings.ENVIRONMENT,
        "accounts": results,
    }


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, request: Request, db: Session = Depends(get_db)):
    """Register a new non-privileged TrustShare account (Individual, Organization, or External)."""
    existing_user = get_user_by_email(db, user_in.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )
    user = create_user(db, user_in, request=request, allow_privileged_role=False)
    return serialize_user_response(db, user)


@router.post("/register-external-invite", response_model=Token, status_code=status.HTTP_201_CREATED)
def register_external_via_invitation(
    invite_in: ExternalInviteRegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Complete External User account setup directly from an active email share invitation."""
    user, _perm = register_external_from_invite(
        db,
        share_token=invite_in.share_token,
        full_name=invite_in.full_name,
        password=invite_in.password,
        request=request,
    )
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


@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    """Authenticate with email and password to receive a JWT bearer token."""
    ip = get_trusted_client_ip(request) or "unknown"
    client_key = f"{ip}:{login_data.email.lower().strip()}"
    _check_and_record_login_failure(client_key, increment=False)

    user = authenticate_user(db, login_data.email, login_data.password)

    if not user:
        _check_and_record_login_failure(client_key, increment=True)
        record_event(
            db,
            action="LOGIN_FAILED",
            details=f"Failed login attempt for '{login_data.email.lower().strip()}'",
            username=login_data.email.lower().strip(),
            resource="/api/v1/auth/login",
            status="FAILURE",
            activity_category="AUTH",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        record_event(
            db,
            action="LOGIN_FAILED",
            details=f"Blocked login for deactivated account '{user.email}'",
            user=user,
            resource="/api/v1/auth/login",
            status="FAILURE",
            activity_category="AUTH",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated. Contact an administrator."
        )

    _clear_login_failures(client_key)
    validate_login_portal(
        db,
        user=user,
        login_portal=login_data.login_portal,
        request=request,
    )

    record_event(
        db,
        action="LOGIN_SUCCESS",
        details=f"Successful login as {user.role}",
        user=user,
        resource="/api/v1/auth/login",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )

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


@router.post("/login-form", response_model=Token)
def login_form(
    request: Request,
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """OAuth2 password form endpoint to enable interactive Swagger UI authorization."""
    user = authenticate_user(db, form_data.username, form_data.password)
    if not user:
        record_event(
            db,
            action="LOGIN_FAILED",
            details=f"Failed OAuth2 form login for '{form_data.username}'",
            username=form_data.username,
            resource="/api/v1/auth/login-form",
            status="FAILURE",
            activity_category="AUTH",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        record_event(
            db,
            action="LOGIN_FAILED",
            details=f"Blocked OAuth2 form login for deactivated account '{user.email}'",
            user=user,
            resource="/api/v1/auth/login-form",
            status="FAILURE",
            activity_category="AUTH",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user account")

    record_event(
        db,
        action="LOGIN_SUCCESS",
        details=f"Successful OAuth2 login as {user.role}",
        user=user,
        resource="/api/v1/auth/login-form",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )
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


@router.post("/refresh", response_model=Token)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Rotate HttpOnly single-use refresh cookie into a fresh access JWT and rotated cookie."""
    verify_cookie_csrf_origin(request)
    cookie_token = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if not cookie_token:
        err_resp = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Refresh session cookie missing or expired."},
        )
        _clear_refresh_cookie(err_resp)
        return err_resp

    try:
        access_token, new_refresh_token, user = rotate_refresh_token(
            db,
            raw_refresh_token=cookie_token,
            request=request,
        )
    except HTTPException as exc:
        err_resp = JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
        )
        _clear_refresh_cookie(err_resp)
        return err_resp

    _set_refresh_cookie(response, new_refresh_token)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": serialize_user_response(db, user),
    }


@router.get("/google/challenge", response_model=GoogleChallengeResponse)
def get_google_oauth_challenge():
    """Issue a short-lived signed state & nonce challenge for Google Identity Services."""
    return issue_google_oauth_challenge()


@router.post("/google", response_model=Union[Token, GoogleOnboardingRequiredResponse])
def google_login(
    google_in: GoogleAuthRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Verify Google ID token and either sign in existing user or issue an onboarding token for new users."""
    verify_cookie_csrf_origin(request)
    google_claims = verify_google_id_token(
        credential=google_in.credential,
        db=db,
        state=google_in.state,
        challenge_token=google_in.challenge_token,
    )
    user, _created = authenticate_or_provision_google_user(
        db,
        google_claims=google_claims,
        request=request,
        provision_if_missing=not google_in.require_onboarding,
        login_portal=google_in.login_portal,
    )
    if user is None:
        onboarding_token = issue_google_onboarding_token(google_claims=google_claims)
        return {
            "onboarding_required": True,
            "onboarding_token": onboarding_token,
            "email": google_claims["email"],
            "name": google_claims["name"],
        }

    validate_login_portal(
        db,
        user=user,
        login_portal=google_in.login_portal,
        request=request,
    )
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


@router.post("/google/complete-onboarding", response_model=Token, status_code=status.HTTP_201_CREATED)
def complete_google_account_onboarding(
    body: GoogleOnboardingCompleteRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Finalize account type selection (Individual or Organization) for a first-time Google Sign-In user."""
    verify_cookie_csrf_origin(request)
    onboarding_claims = verify_google_onboarding_token(
        db=db,
        onboarding_token=body.onboarding_token,
    )
    user = complete_google_onboarding(
        db,
        google_claims=onboarding_claims,
        account_type=body.account_type,
        full_name=body.full_name,
        organization_name=body.organization_name,
        business_email=body.business_email,
        organization_description=body.organization_description,
        request=request,
    )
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


@router.post("/google/link", response_model=UserResponse)
def link_google_account(
    google_in: GoogleAuthRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Explicitly verify and link Google identity (`sub`) to the authenticated user's account."""
    verify_cookie_csrf_origin(request)
    google_claims = verify_google_id_token(
        credential=google_in.credential,
        db=db,
        state=google_in.state,
        challenge_token=google_in.challenge_token,
    )
    linked = link_google_identity_to_user(
        db,
        current_user=current_user,
        google_claims=google_claims,
        request=request,
    )
    return serialize_user_response(db, linked)


@router.post("/google/unlink", response_model=UserResponse)
def unlink_google_account(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Unlink Google identity cleanly when a local password exists."""
    verify_cookie_csrf_origin(request)
    unlinked = unlink_google_identity_from_user(db, current_user=current_user, request=request)
    return serialize_user_response(db, unlinked)


@router.post("/verify-email")
def verify_email_address(
    body: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """Verify a TrustShare account email using a single-use SHA-256 hashed token."""
    ip = get_trusted_client_ip(request) or "unknown"
    _enforce_email_rate_limit(f"verify_consume:{ip}")

    token_row, user = consume_email_token(
        db,
        raw_token=body.token,
        purpose="email_verification",
    )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated.")

    if not user.email_verified or token_row.target_email == user.email.lower().strip():
        user.email_verified = True
        user.email_verified_at = datetime.now(timezone.utc)
        db.add(user)

    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Verified email ownership for '{user.email}'",
        user=user,
        resource="/api/v1/auth/verify-email",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="INFO",
        title="Email Address Verified",
        description="Your email address has been verified successfully.",
        resource=user.email,
    )
    return {"message": "Email address verified successfully.", "email_verified": True}


@router.post("/resend-verification")
def resend_verification_email_endpoint(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Issue a new verification token and send via Resend when configured."""
    if current_user.email_verified:
        raise HTTPException(status_code=400, detail="Your email address is already verified.")

    ip = get_trusted_client_ip(request) or "unknown"
    _enforce_email_rate_limit(f"verify_resend:{ip}:{current_user.id}")

    delivery = send_verification_email(db, user=current_user)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Requested email verification dispatch ({delivery.get('status')})",
        user=current_user,
        resource="/api/v1/auth/resend-verification",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )
    return {
        "message": (
            "Verification email dispatched. Please check your inbox."
            if delivery.get("sent")
            else "Email delivery is currently unavailable or not configured."
        ),
        "delivery": delivery,
    }


@router.post("/forgot-password")
def forgot_password(
    body: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    """
    Request a password reset email. Always returns an identical generic message
    regardless of account existence to prevent email enumeration.
    """
    ip = get_trusted_client_ip(request) or "unknown"
    clean_email = body.email.lower().strip()
    _enforce_email_rate_limit(f"forgot_pw:{ip}")
    _enforce_email_rate_limit(f"forgot_pw_email:{clean_email}")

    user = get_user_by_email(db, clean_email)
    if user and user.is_active and user.role != "Guest":
        delivery = send_password_reset_email(db, user=user)
        record_event(
            db,
            action="ACCOUNT_ACTIVITY",
            details=f"Password reset requested ({delivery.get('status')})",
            user=user,
            resource="/api/v1/auth/forgot-password",
            status="SUCCESS",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )

    return {
        "message": "If an account exists for that email address, a password reset link has been sent."
    }


@router.post("/reset-password")
def reset_password(
    body: ResetPasswordRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Consume a single-use password reset token, update password, and revoke active sessions."""
    ip = get_trusted_client_ip(request) or "unknown"
    _enforce_email_rate_limit(f"reset_consume:{ip}")

    _, user = consume_email_token(
        db,
        raw_token=body.token,
        purpose="password_reset",
    )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="User account is deactivated.")

    user.hashed_password = get_password_hash(body.new_password)
    if user.auth_provider == "google" or user.google_sub:
        user.auth_provider = "both"
    if not user.email_verified:
        user.email_verified = True
        user.email_verified_at = datetime.now(timezone.utc)
    db.add(user)

    revoked_sessions = revoke_all_user_refresh_tokens(db, user.id, commit=False)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Password reset completed via email token; {revoked_sessions} refresh session(s) revoked",
        user=user,
        resource="/api/v1/auth/reset-password",
        status="SUCCESS",
        activity_category="SECURITY",
        request=request,
        commit=False,
    )
    db.commit()
    _clear_refresh_cookie(response)
    delete_cache(f"user_session:{user.id}")

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="HIGH",
        title="Password Reset Completed",
        description="Your TrustShare password was reset and all previous refresh sessions were revoked.",
        resource=user.email,
    )
    send_security_alert_email(
        db,
        user=user,
        event_title="TrustShare Password Reset Completed",
        description="Your password was changed using a verified reset link and all existing refresh sessions were revoked.",
        severity="HIGH",
        resource=user.email,
        bypass_opt_out=True,
    )
    return {
        "message": "Password reset successfully. Previous active sessions have been revoked.",
        "sessions_revoked": revoked_sessions,
    }


@router.patch("/email-preferences", response_model=UserResponse)
def update_email_preferences(
    pref_in: EmailPreferencesUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Toggle optional notification emails (sharing invitations & non-mandatory security alerts)."""
    current_user.email_notifications_enabled = bool(pref_in.email_notifications_enabled)
    db.add(current_user)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Updated email notifications preference to {current_user.email_notifications_enabled}",
        user=current_user,
        resource="/api/v1/auth/email-preferences",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(current_user)
    return serialize_user_response(db, current_user)


@router.get("/me", response_model=UserResponse)
def read_current_user(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Retrieve profile and storage metrics of the currently authenticated user."""
    return serialize_user_response(db, current_user)


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    profile_in: UserProfileUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update authenticated user's display name and record an audit trail event."""
    cleaned_name = profile_in.full_name.strip()
    if len(cleaned_name) < 2:
        raise HTTPException(status_code=400, detail="Full name must be at least 2 characters.")
    old_name = current_user.full_name
    current_user.full_name = cleaned_name
    db.add(current_user)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Updated account display name from '{old_name}' to '{cleaned_name}'",
        user=current_user,
        resource="/api/v1/auth/me",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(current_user)
    return serialize_user_response(db, current_user)


@router.post("/change-password")
def change_my_password(
    pw_in: PasswordChangeRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Change authenticated user's password and revoke all existing refresh sessions."""
    if not current_user.hashed_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google-authenticated accounts without a local password cannot rotate local passwords.",
        )
    if not verify_password(pw_in.current_password, current_user.hashed_password):
        record_event(
            db,
            action="ACCOUNT_ACTIVITY",
            details="Failed password change verification due to incorrect current password",
            user=current_user,
            resource="/api/v1/auth/change-password",
            status="FAILURE",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")

    if pw_in.current_password == pw_in.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )

    current_user.hashed_password = get_password_hash(pw_in.new_password)
    db.add(current_user)
    revoked_sessions = revoke_all_user_refresh_tokens(db, current_user.id, commit=False)
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details=f"Account password rotated and {revoked_sessions} refresh session(s) revoked",
        user=current_user,
        resource="/api/v1/auth/change-password",
        status="SUCCESS",
        activity_category="SECURITY",
        request=request,
        commit=False,
    )
    db.commit()
    _clear_refresh_cookie(response)
    delete_cache(f"user_session:{current_user.id}")

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=current_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="MEDIUM",
        title="Account Password Changed",
        description="Your TrustShare password was updated and previous active sessions were revoked.",
        resource=current_user.email,
    )
    send_security_alert_email(
        db,
        user=current_user,
        event_title="Account Password Changed",
        description="Your TrustShare password was rotated and all previous refresh sessions were revoked.",
        severity="MEDIUM",
        resource=current_user.email,
        bypass_opt_out=True,
    )
    return {
        "message": "Password updated successfully. Previous refresh sessions revoked.",
        "sessions_revoked": revoked_sessions,
        "reauth_required": True,
    }


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    logout_in: Optional[LogoutRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    """Revoke active JWT access token and HttpOnly refresh cookie/session(s), and log event."""
    verify_cookie_csrf_origin(request)
    if token:
        revoke_token(db, token, current_user.id)
    cookie_refresh = request.cookies.get(settings.REFRESH_COOKIE_NAME)
    if logout_in and logout_in.revoke_all_sessions:
        revoke_all_user_refresh_tokens(db, current_user.id)
    else:
        if cookie_refresh:
            revoke_refresh_token(db, cookie_refresh)
        if logout_in and logout_in.refresh_token:
            revoke_refresh_token(db, logout_in.refresh_token)

    _clear_refresh_cookie(response)
    record_event(
        db,
        action="LOGOUT",
        details="User logged out and session tokens + HttpOnly cookie revoked",
        user=current_user,
        resource="/api/v1/auth/logout",
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )
    delete_cache(f"user_session:{current_user.id}")

    return {"message": "Logged out successfully"}


@router.get("/users", response_model=List[UserResponse])
def list_all_users_admin(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin)
):
    """Admin-only endpoint: Retrieve all system users for governance and auditing."""
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [serialize_user_response(db, u) for u in users]


@router.patch("/users/{user_id}/status", response_model=UserResponse)
def update_user_status_admin(
    user_id: str,
    status_in: UserStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Activate or deactivate a user account."""
    if user_id == admin_user.id and not status_in.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot deactivate their own active account.",
        )

    target_user = get_user_by_id(db, user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="Target user not found")

    target_user.is_active = status_in.is_active
    db.add(target_user)
    if not status_in.is_active:
        revoke_all_user_refresh_tokens(db, target_user.id)
    record_event(
        db,
        action="USER_STATUS_CHANGE",
        details=f"Admin {'activated' if status_in.is_active else 'deactivated'} user '{target_user.email}'",
        user=admin_user,
        resource=target_user.email,
        status="SUCCESS",
        activity_category="ADMIN",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(target_user)

    from app.services.notification_service import create_notification, notify_admins

    state_word = "activated" if status_in.is_active else "deactivated"
    create_notification(
        db,
        recipient_user_id=target_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="MEDIUM" if not status_in.is_active else "INFO",
        title=f"Account {state_word.capitalize()}",
        description=f"An administrator {state_word} your TrustShare account.",
        resource=target_user.email,
    )
    notify_admins(
        db,
        notification_type="ADMIN_ALERT",
        severity="INFO",
        title=f"User Account {state_word.capitalize()}",
        description=f"Admin '{admin_user.email}' {state_word} user '{target_user.email}'.",
        resource=target_user.email,
        isolated=True,
    )
    send_security_alert_email(
        db,
        user=target_user,
        event_title=f"Account {state_word.capitalize()}",
        description=f"An administrator {state_word} your TrustShare account.",
        severity="MEDIUM" if not status_in.is_active else "INFO",
        resource=target_user.email,
        bypass_opt_out=True,
    )
    return serialize_user_response(db, target_user)


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user_governance_admin(
    user_id: str,
    user_in: AdminUserUpdate,
    request: Request,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Manage target user's role, storage quota, and active status."""
    target_user = get_user_by_id(db, user_id)
    if not target_user:
        raise HTTPException(status_code=404, detail="Target user not found")

    changes = []

    if user_in.role is not None:
        normalized_role = user_in.role.strip().capitalize()
        if normalized_role not in ("Admin", "Organization", "User", "External", "Guest"):
            raise HTTPException(
                status_code=400,
                detail="Role must be Admin, Organization, User, External, or Guest.",
            )
        if user_id == admin_user.id and normalized_role != "Admin":
            raise HTTPException(
                status_code=400,
                detail="Administrators cannot demote their own active Admin role.",
            )
        if target_user.role != normalized_role:
            changes.append(f"role {target_user.role}->{normalized_role}")
            target_user.role = normalized_role
            target_user.account_type = (
                "admin"
                if normalized_role == "Admin"
                else "organization"
                if normalized_role == "Organization"
                else "external"
                if normalized_role in ("External", "Guest")
                else "individual"
            )

    if user_in.storage_quota_bytes is not None:
        if user_in.storage_quota_bytes < target_user.storage_used_bytes:
            raise HTTPException(
                status_code=400,
                detail="New quota cannot be lower than the user's currently used storage.",
            )
        if target_user.storage_quota_bytes != user_in.storage_quota_bytes:
            changes.append(f"quota->{user_in.storage_quota_bytes}B")
            target_user.storage_quota_bytes = user_in.storage_quota_bytes

    if user_in.is_active is not None:
        if user_id == admin_user.id and not user_in.is_active:
            raise HTTPException(
                status_code=400,
                detail="Administrators cannot deactivate their own active account.",
            )
        if target_user.is_active != user_in.is_active:
            changes.append("activated" if user_in.is_active else "deactivated")
            target_user.is_active = user_in.is_active
            if not user_in.is_active:
                revoke_all_user_refresh_tokens(db, target_user.id)

    db.add(target_user)
    summary = ", ".join(changes) if changes else "no effective changes"
    record_event(
        db,
        action="USER_STATUS_CHANGE",
        details=f"Admin '{admin_user.email}' updated user '{target_user.email}' ({summary})",
        user=admin_user,
        resource=target_user.email,
        status="SUCCESS",
        activity_category="ADMIN",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(target_user)

    if changes:
        from app.services.notification_service import create_notification, notify_admins

        create_notification(
            db,
            recipient_user_id=target_user.id,
            notification_type="ACCOUNT_ACTIVITY",
            severity="MEDIUM",
            title="Account Governance Updated",
            description=f"An administrator updated your account settings ({summary}).",
            resource=target_user.email,
        )
        notify_admins(
            db,
            notification_type="ADMIN_ALERT",
            severity="INFO",
            title="User Governance Updated",
            description=f"Admin '{admin_user.email}' updated '{target_user.email}' ({summary}).",
            resource=target_user.email,
            isolated=True,
        )
        send_security_alert_email(
            db,
            user=target_user,
            event_title="Account Governance Updated",
            description=f"An administrator updated your TrustShare account settings ({summary}).",
            severity="MEDIUM",
            resource=target_user.email,
            bypass_opt_out=True,
        )
    return serialize_user_response(db, target_user)


@router.get("/audit-logs")
def get_system_audit_logs(
    action: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Retrieve recent security and file activity audit logs."""
    query = db.query(AuditLog, User).outerjoin(User, AuditLog.user_id == User.id)
    expanded = expand_action_filter(action)
    if expanded:
        query = query.filter(AuditLog.action.in_(expanded))

    rows = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "username": log.username or (usr.email if usr else "System"),
            "user_email": usr.email if usr else (log.username or "System"),
            "user_name": usr.full_name if usr else (log.username or "System"),
            "file_id": log.file_id,
            "action": log.action,
            "event_type": log.action,
            "activity_category": getattr(log, "activity_category", "SYSTEM"),
            "resource": getattr(log, "resource", None),
            "status": getattr(log, "status", "SUCCESS"),
            "ip_address": log.ip_address,
            "details": log.details,
            "created_at": log.created_at.isoformat() if log.created_at else None,
        }
        for log, usr in rows
    ]


@router.get("/audit-logs/mongodb")
def get_mongodb_audit_logs_endpoint(
    collection: str = Query("security_audit_events"),
    action: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    admin_user: User = Depends(require_admin),
):
    """Admin-only endpoint: Retrieve non-relational audit stream stored in MongoDB."""
    allowed_collections = {"user_activity_logs", "file_activity_logs", "security_audit_events"}
    if collection not in allowed_collections:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid collection. Allowed collections: {', '.join(sorted(allowed_collections))}",
        )
    health = check_mongodb_connection()
    if health.get("status") != "connected":
        return {
            "status": health.get("status", "disconnected"),
            "collection": collection,
            "events": [],
            "details": health,
        }
    events = get_mongo_audit_logs(collection_name=collection, limit=limit, action=action)
    return {
        "status": "connected",
        "collection": collection,
        "count": len(events),
        "events": events,
    }
