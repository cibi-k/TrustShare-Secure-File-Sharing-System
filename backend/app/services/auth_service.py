from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import verify_password, get_password_hash, decode_access_token
from app.core.redis_client import get_cache, set_cache
from app.models.user import User
from app.models.revoked_token import RevokedToken
from app.schemas.auth_schema import TokenPayload
from app.schemas.user_schema import UserCreate
from app.services.audit_service import record_event

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login-form",
    auto_error=False
)

def get_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == email.lower().strip()).first()

def get_user_by_id(db: Session, user_id: str) -> User | None:
    return db.query(User).filter(User.id == user_id).first()

def create_user(db: Session, user_in: UserCreate, request: Request | None = None) -> User:
    # Role normalization (Admin | User | Guest)
    role_normalized = (user_in.role or "User").capitalize()
    if role_normalized not in ["Admin", "User", "Guest"]:
        role_normalized = "User"

    user = User(
        email=user_in.email.lower().strip(),
        full_name=user_in.full_name.strip(),
        hashed_password=get_password_hash(user_in.password),
        role=role_normalized,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    record_event(
        db,
        action="REGISTER",
        details=f"Registered account '{user.email}' (Role: {user.role})",
        user=user,
        resource=user.email,
        status="SUCCESS",
        activity_category="AUTH",
        request=request,
    )

    from app.services.notification_service import create_notification

    create_notification(
        db,
        recipient_user_id=user.id,
        notification_type="ACCOUNT_ACTIVITY",
        severity="INFO",
        title="Welcome to TrustShare",
        description=f"Your {user.role} account '{user.email}' was created and secured cleanly.",
        resource=user.email,
    )

    return user

def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(db, email)
    if not user:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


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
    """RBAC Guard: Prevents read-only Guest accounts from writing or deleting assets."""
    if current_user.role.lower() == "guest":
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details="Read-only Guest account attempted protected write/delete operation",
            user=current_user,
            resource=request.url.path if request else "/files",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guest accounts have read-only access. Upload and modification privileges are restricted."
        )
    return current_user
