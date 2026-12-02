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
from app.core.security import create_access_token
from app.core.mongodb import log_mongo_event, get_mongo_audit_logs, check_mongodb_connection
from app.core.redis_client import set_cache, delete_cache, get_redis_client, mark_redis_unavailable
from app.schemas.auth_schema import LoginRequest, Token
from app.schemas.user_schema import UserCreate, UserResponse
from app.models.audit import AuditLog
from app.models.user import User
from app.services.auth_service import (
    authenticate_user,
    create_user,
    get_user_by_email,
    get_user_by_id,
    get_current_user,
    oauth2_scheme,
    require_admin,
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
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    """Register a new TrustShare user account (Admin, User, or Guest)."""
    existing_user = get_user_by_email(db, user_in.email)
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists."
        )
    return create_user(db, user_in)


@router.post("/login", response_model=Token)
def login(login_data: LoginRequest, request: Request, db: Session = Depends(get_db)):
    """Authenticate with email and password to receive a JWT bearer token."""
    ip = request.client.host if request.client else "unknown"
    client_key = f"{ip}:{login_data.email.lower().strip()}"
    _check_and_record_login_failure(client_key, increment=False)

    user = authenticate_user(db, login_data.email, login_data.password)
    user_agent = request.headers.get("user-agent", "unknown")

    if not user:
        _check_and_record_login_failure(client_key, increment=True)
        log_mongo_event("security_audit_events", {
            "action": "LOGIN_FAILED",
            "attempted_email": login_data.email,
            "ip_address": ip,
            "user_agent": user_agent[:200]
        })
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is deactivated. Contact an administrator."
        )

    _clear_login_failures(client_key)

    # 1. Relational DB Audit Log
    audit = AuditLog(
        user_id=user.id,
        action="LOGIN",
        ip_address=ip,
        user_agent=user_agent[:250],
        details=f"User logged in ({user.role})"
    )
    db.add(audit)
    db.commit()

    # 2. MongoDB Document Audit Event
    log_mongo_event("user_activity_logs", {
        "user_id": user.id,
        "email": user.email,
        "action": "LOGIN",
        "ip_address": ip,
        "user_agent": user_agent[:200],
        "role": user.role
    })

    # 3. Redis Session Tracking
    access_token = create_access_token(subject=user.id)
    set_cache(f"user_session:{user.id}", user.email, expire_seconds=86400)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user
    }


@router.post("/login-form", response_model=Token)
def login_form(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """OAuth2 password form endpoint to enable interactive Swagger UI authorization."""
    user = authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive user account")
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


@router.post("/logout")
def logout(
    current_user: User = Depends(get_current_user),
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
):
    """Revoke active JWT token (Redis + DB), clear session cache, and log event."""
    if token:
        revoke_token(db, token, current_user.id)

    audit = AuditLog(
        user_id=current_user.id,
        action="LOGOUT",
        details="User logged out and JWT token revoked"
    )
    db.add(audit)
    db.commit()

    log_mongo_event("user_activity_logs", {
        "user_id": current_user.id,
        "email": current_user.email,
        "action": "LOGOUT"
    })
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
    db.add(
        AuditLog(
            user_id=admin_user.id,
            action="USER_STATUS_CHANGE",
            details=f"{'Activated' if status_in.is_active else 'Deactivated'} user '{target_user.email}'",
        )
    )
    db.commit()
    db.refresh(target_user)

    log_mongo_event(
        "security_audit_events",
        {
            "action": "USER_STATUS_CHANGE",
            "admin_id": admin_user.id,
            "target_user_id": target_user.id,
            "is_active": status_in.is_active,
        },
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
    if action:
        query = query.filter(AuditLog.action == action.upper().strip())

    rows = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": log.id,
            "user_id": log.user_id,
            "user_email": usr.email if usr else "System",
            "user_name": usr.full_name if usr else "System",
            "file_id": log.file_id,
            "action": log.action,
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
