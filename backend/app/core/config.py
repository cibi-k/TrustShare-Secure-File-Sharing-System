import os
from typing import List, Optional
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "TrustShare"
    VERSION: str = "2.0.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"  # "development" | "production"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in ("production", "prod")
    
    # Security & JWT
    SECRET_KEY: str = "trustshare_development_super_secret_jwt_key_2026_change_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15  # Short-lived 15-minute access JWT paired with HttpOnly refresh cookie
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    REFRESH_COOKIE_NAME: str = "trustshare_refresh_token"
    REFRESH_COOKIE_PATH: str = "/api/v1/auth"
    REFRESH_COOKIE_DOMAIN: Optional[str] = None
    REFRESH_COOKIE_SAMESITE: Optional[str] = None  # "lax" (same-site domain / local dev) or "none" (cross-site HTTPS)
    LOGIN_RATE_LIMIT_MAX_ATTEMPTS: int = 15
    LOGIN_RATE_LIMIT_WINDOW_SECONDS: int = 60
    ENABLE_DEMO_SEED: bool = True
    DEMO_MODE_ENABLED: Optional[bool] = None
    DEMO_USER_EMAIL: Optional[str] = None
    DEMO_USER_PASSWORD: Optional[str] = None
    DEMO_ORG_EMAIL: Optional[str] = None
    DEMO_ORG_PASSWORD: Optional[str] = None
    DEMO_EXTERNAL_EMAIL: Optional[str] = None
    DEMO_EXTERNAL_PASSWORD: Optional[str] = None
    DEMO_ADMIN_EMAIL: Optional[str] = None
    DEMO_EXPOSE_PASSWORDS: bool = False

    @property
    def allow_demo_seeding(self) -> bool:
        return (not self.is_production) and bool(self.ENABLE_DEMO_SEED)

    @property
    def is_demo_mode_enabled(self) -> bool:
        if self.DEMO_MODE_ENABLED is not None:
            return bool(self.DEMO_MODE_ENABLED)
        return self.allow_demo_seeding

    @property
    def cookie_samesite(self) -> str:
        override = (self.REFRESH_COOKIE_SAMESITE or "").strip().lower()
        if override in ("lax", "strict", "none"):
            return override
        return "none" if self.is_production else "lax"

    @property
    def cookie_secure(self) -> bool:
        return self.is_production or self.cookie_samesite == "none"

    # Google OAuth 2.0 (GIS ID Token Verification)
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""

    @property
    def is_google_oauth_configured(self) -> bool:
        return bool(self.GOOGLE_CLIENT_ID.strip())

    # Transactional Email Delivery (Resend)
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "TrustShare <onboarding@resend.dev>"
    EMAIL_ENABLED: bool = True
    EMAIL_VERIFICATION_EXPIRE_HOURS: int = 24
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    EMAIL_RATE_LIMIT_MAX_ATTEMPTS: int = 5
    EMAIL_RATE_LIMIT_WINDOW_SECONDS: int = 300
    PUBLIC_APP_URL: Optional[str] = None
    PRODUCTION_APP_URL: str = "https://trustshare-cibik.vercel.app"

    @property
    def is_email_configured(self) -> bool:
        return bool(
            self.EMAIL_ENABLED
            and self.RESEND_API_KEY.strip()
            and self.EMAIL_FROM.strip()
        )

    @property
    def resolved_app_url(self) -> str:
        from urllib.parse import urlparse

        for raw in (self.PUBLIC_APP_URL, self.FRONTEND_URL):
            candidate = (raw or "").strip().strip("\"'").rstrip("/")
            if not candidate:
                continue
            if self.is_production:
                host = (urlparse(candidate).hostname or "").lower()
                if host in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
                    continue
            return candidate

        if self.is_production:
            prod_default = (self.PRODUCTION_APP_URL or "").strip().strip("\"'").rstrip("/")
            return prod_default or "https://trustshare-cibik.vercel.app"
        return "http://localhost:5173"

    # Suspicious Activity Detection Thresholds (Milestone 3 - Task VI)
    SUSPICIOUS_WINDOW_SECONDS: int = 300  # 5-minute detection & alert dedup window
    SUSPICIOUS_FAILED_LOGIN_THRESHOLD: int = 5
    SUSPICIOUS_UNAUTHORIZED_THRESHOLD: int = 3
    SUSPICIOUS_INVALID_SHARE_THRESHOLD: int = 4
    SUSPICIOUS_DOWNLOAD_BURST_THRESHOLD: int = 20
    SUSPICIOUS_PERMISSION_CHANGE_THRESHOLD: int = 6
    SUSPICIOUS_ACCOUNT_IP_THRESHOLD: int = 3

    # Server-Side AES-256-GCM Encryption
    ENCRYPTION_ENABLED: bool = True
    FILE_ENCRYPTION_KEY: Optional[str] = None
    LOCAL_KEY_FILE: str = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", ".trustshare_local.key")
    )
    
    # 1. Relational Database (PostgreSQL / SQLite fallback)
    # Default is SQLite for reliable zero-config testing & offline evaluations.
    # Set DATABASE_URL=postgresql+psycopg2://postgres:postgres@localhost:5432/trustshare_db in .env for PostgreSQL.
    DATABASE_URL: str = "sqlite:///./trustshare.db"

    # 2. Document Database (MongoDB for Activity Logs & Security Audits)
    MONGODB_URL: str = "mongodb://localhost:27017"
    MONGODB_DB_NAME: str = "trustshare_logs"
    MONGODB_ENABLED: bool = True

    # 3. In-Memory Cache & Session Store (Redis)
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_ENABLED: bool = True
    
    # Storage Engine Configuration
    STORAGE_TYPE: str = "local"  # "local" | "s3"
    LOCAL_STORAGE_DIR: str = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "storage_root")
    )
    MAX_FILE_SIZE_BYTES: int = 50 * 1024 * 1024  # 50 MB
    DEFAULT_STORAGE_QUOTA_BYTES: int = 1 * 1024 * 1024 * 1024  # 1 GB per user

    # AWS S3 Cloud Storage Configuration (Phase 2)
    AWS_PROFILE: str = ""  # Optional local AWS CLI named profile (e.g. trustshare-dev)
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "ap-south-1"
    AWS_S3_BUCKET_NAME: str = ""
    AWS_S3_PREFIX: str = "trustshare-vault"
    AWS_S3_PRESIGNED_EXPIRY_SECONDS: int = 300
    AWS_S3_ENDPOINT_URL: Optional[str] = None

    @property
    def is_s3_configured(self) -> bool:
        has_profile = bool(self.AWS_PROFILE.strip())
        has_keys = bool(self.AWS_ACCESS_KEY_ID.strip() and self.AWS_SECRET_ACCESS_KEY.strip())
        return bool(self.AWS_S3_BUCKET_NAME.strip() and (has_profile or has_keys))
    
    # Allowed File Extensions for Secure Uploads (Security Task 7)
    ALLOWED_EXTENSIONS: List[str] = [
        ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
        ".txt", ".csv", ".json", ".xml", ".html", ".css", ".js", ".ts", ".py",
        ".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp",
        ".mp3", ".wav", ".mp4", ".mov", ".mkv",
        ".zip", ".tar", ".gz", ".7z", ".rar"
    ]

    # CORS Origins for Frontend Integration
    FRONTEND_URL: str = ""
    CORS_ORIGIN_REGEX: Optional[str] = None
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    # Comma-separated proxy IPs/CIDRs permitted to supply X-Forwarded-For (never use '*' in production)
    TRUSTED_PROXY_IPS: str = "127.0.0.1/32,::1/128"

    class Config:
        env_file = ".env"
        case_sensitive = True

settings = Settings()

# Ensure local storage directory exists
os.makedirs(settings.LOCAL_STORAGE_DIR, exist_ok=True)
