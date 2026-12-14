import time
import threading
from collections import defaultdict, deque
from fastapi import APIRouter, Depends, HTTPException, status, Request, Query
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import List, Optional
from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash, verify_password
from app.core.mongodb import get_mongo_audit_logs, check_mongodb_connection
from app.core.redis_client import set_cache, delete_cache, get_redis_client, mark_redis_unavailable
from app.schemas.auth_schema import LoginRequest, Token
from app.schemas.user_schema import PasswordChangeRequest, UserCreate, UserProfileUpdate, UserResponse
from app.models.audit import AuditLog
from app.models.user import User
from app.services.audit_service import expand_action_filter, record_event
from app.services.auth_service import (
    authenticate_user,
    create_user,
    get_user_by_email,
    get_user_by_id,
    get_current_user,
    oauth2_scheme,
    require_admin,
    require_not_guest,
    revoke_token,
)

router = APIRouter()

_rate_lock = threading.Lock()
_failed_login_attempts: dict[str, deque] = defaultdict(deque)


class UserStatusUpdate(BaseModel):
    is_active: bool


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


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_in: UserCreate, request: Request, db: Session = Depends(get_db)):
    """Register a new TrustShare user account (Admin, User, or Guest)."""
    existing_user = get_user_by_email(db, user_in.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )
    return create_user(db, user_in, request=request)


@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Authenticate with email and password to receive a JWT bearer token."""
    ip = request.client.host if request.client else "unknown"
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
    set_cache(f"user_session:{user.id}", user.email, expire_seconds=86400)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/login-form", response_model=Token)
def login_form(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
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
    set_cache(f"user_session:{user.id}", user.email, expire_seconds=86400)
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.get("/me", response_model=UserResponse)
def read_current_user(current_user: User = Depends(get_current_user)):
    """Retrieve profile and storage metrics of the currently authenticated user."""
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_my_profile(
    profile_in: UserProfileUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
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
    return current_user


@router.post("/change-password")
def change_my_password(
    pw_in: PasswordChangeRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Change authenticated user's password safely without logging secret values."""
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
    record_event(
        db,
        action="ACCOUNT_ACTIVITY",
        details="Account password rotated by authenticated user",
        user=current_user,
        resource="/api/v1/auth/change-password",
        status="SUCCESS",
        activity_category="SECURITY",
        request=request,
        commit=False,
    )
    db.commit()

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=current_user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="MEDIUM",
        title="Account Password Changed",
        description="Your TrustShare password was successfully updated.",
        resource=current_user.email,
    )
    return {"message": "Password updated successfully."}


@router.post("/logout")
def logout(
    request: Request,
    current_user: User = Depends(get_current_user),
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    """Revoke active JWT token (Redis + DB), clear session cache, and log event."""
    if token:
        revoke_token(db, token, current_user.id)

    record_event(
        db,
        action="LOGOUT",
        details="User logged out and JWT token revoked",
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
    return db.query(User).order_by(User.created_at.desc()).all()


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
    return target_user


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
