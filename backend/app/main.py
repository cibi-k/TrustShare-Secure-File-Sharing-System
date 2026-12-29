from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from app.core.config import settings
from app.core.database import engine, Base, SessionLocal, ensure_milestone2_schema
from app.core.security import get_password_hash, validate_production_security
from app.core.encryption import get_master_key
from app.models import *  # Import all models to ensure schema registration
from app.models.user import User
from app.api.v1.router import api_router

def seed_demo_accounts():
    """Seeds local-development demo accounts only when explicitly permitted outside production."""
    if not settings.allow_demo_seeding:
        return
    db = SessionLocal()
    try:
        demo_accounts = [
            ("intern@trustshare.io", "Cibi K (Intern)", "UserPassword123!", "User"),
            ("admin@trustshare.io", "Admin Security Lead", "AdminPassword123!", "Admin"),
            ("guest@trustshare.io", "Guest Auditor", "GuestPassword123!", "Guest")
        ]
        for email, full_name, password, role in demo_accounts:
            existing = db.query(User).filter(User.email == email).first()
            if not existing:
                u = User(
                    email=email,
                    full_name=full_name,
                    hashed_password=get_password_hash(password),
                    role=role,
                    storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
                    storage_used_bytes=0,
                    is_active=True
                )
                db.add(u)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Demo account seeding notice: {e}")
    finally:
        db.close()

@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_production_security()
    # Ensure all tables and Milestone 2/3/Stage 2 columns exist cleanly without data loss
    Base.metadata.create_all(bind=engine)
    ensure_milestone2_schema(engine)
    # Initialize AES-256 master key readiness when encryption is enabled
    if settings.ENCRYPTION_ENABLED:
        get_master_key()
    # Seed demonstration credentials strictly outside production
    if settings.allow_demo_seeding:
        seed_demo_accounts()
    yield

app = FastAPI(
    title=f"{settings.PROJECT_NAME} – Secure File-Sharing API",
    version=settings.VERSION,
    description="Enterprise-grade REST API backend for TrustShare file management, AES-256-GCM encryption, authentication, and access governance.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# Compress JSON API responses >= 500 bytes for faster network transfers
app.add_middleware(GZipMiddleware, minimum_size=500)

# HTTP Security Headers Middleware
@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

# Enable CORS for frontend applications
_cors_origins = list(settings.CORS_ORIGINS)
if settings.FRONTEND_URL and settings.FRONTEND_URL.strip():
    _frontend_origin = settings.FRONTEND_URL.strip().rstrip("/")
    if _frontend_origin not in _cors_origins:
        _cors_origins.append(_frontend_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 routes
app.include_router(api_router, prefix=settings.API_V1_STR)

@app.get("/", tags=["Health Check"])
def root():
    return {
        "status": "online",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs_url": "/docs",
        "api_v1": settings.API_V1_STR
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
