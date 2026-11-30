from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.core.security import create_access_token
from app.core.mongodb import log_mongo_event
from app.core.redis_client import set_cache, delete_cache
from app.schemas.auth_schema import LoginRequest, Token
from app.schemas.user_schema import UserCreate, UserResponse
from app.models.audit import AuditLog
from app.models.user import User
from app.services.auth_service import (
    authenticate_user,
    create_user,
    get_user_by_email,
    get_current_user,
    require_admin
)

router = APIRouter()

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
    user = authenticate_user(db, login_data.email, login_data.password)
    ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "unknown")

    if not user:
        # Log failed security attempt in MongoDB & Audit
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
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User account is deactivated."
        )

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
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Log the logout event in audit history and invalidate Redis session."""
    audit = AuditLog(
        user_id=current_user.id,
        action="LOGOUT",
        details="User logged out"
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
