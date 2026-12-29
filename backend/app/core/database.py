from sqlalchemy import create_engine, text, inspect
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from typing import Generator, Dict, Any
from app.core.config import settings

# Normalize legacy postgres:// scheme for SQLAlchemy 2.x compatibility (e.g. Render/Neon URLs)
_database_url = settings.DATABASE_URL
if _database_url.startswith("postgres://"):
    _database_url = "postgresql://" + _database_url[len("postgres://"):]

# Configure connection arguments and pooling based on database engine
_is_sqlite = _database_url.startswith("sqlite")
connect_args = {"check_same_thread": False} if _is_sqlite else {}
_pool_kwargs = (
    {}
    if _is_sqlite
    else {
        "pool_size": 5,
        "max_overflow": 10,
        "pool_recycle": 300,
    }
)

engine = create_engine(
    _database_url,
    connect_args=connect_args,
    pool_pre_ping=not _is_sqlite,
    echo=False,
    **_pool_kwargs,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def ensure_milestone2_schema(target_engine=engine) -> None:
    """
    Safely adds Milestone 2 and storage provider columns to pre-existing tables without dropping data.
    Existing Milestone 1 files stored prior to M2 are marked unencrypted (NONE) on local storage.
    """
    inspector = inspect(target_engine)
    existing_tables = set(inspector.get_table_names())
    bool_false = "FALSE" if target_engine.dialect.name == "postgresql" else "0"

    migrations = {
        "users": [
            ("account_type", "VARCHAR(32) NOT NULL DEFAULT 'individual'"),
        ],
        "files": [
            ("is_encrypted", f"BOOLEAN NOT NULL DEFAULT {bool_false}"),
            ("encryption_algorithm", "VARCHAR(32) NOT NULL DEFAULT 'NONE'"),
            ("storage_provider", "VARCHAR(32) NOT NULL DEFAULT 'local'"),
            ("organization_id", "VARCHAR(36)"),
        ],
        "folders": [
            ("organization_id", "VARCHAR(36)"),
        ],
        "file_permissions": [
            ("shared_with_email", "VARCHAR(255)"),
            ("created_by_user_id", "VARCHAR(36)"),
            ("is_revoked", f"BOOLEAN NOT NULL DEFAULT {bool_false}"),
            ("organization_id", "VARCHAR(36)"),
            ("team_id", "VARCHAR(36)"),
            ("share_scope", "VARCHAR(20) NOT NULL DEFAULT 'external'"),
            ("invitation_status", "VARCHAR(20) NOT NULL DEFAULT 'accepted'"),
        ],
        "audit_logs": [
            ("username", "VARCHAR(255)"),
            ("activity_category", "VARCHAR(32) NOT NULL DEFAULT 'SYSTEM'"),
            ("resource", "VARCHAR(255)"),
            ("status", "VARCHAR(20) NOT NULL DEFAULT 'SUCCESS'"),
            ("organization_id", "VARCHAR(36)"),
        ],
        "notifications": [
            ("delivery_channel", "VARCHAR(32) NOT NULL DEFAULT 'in_app'"),
            ("delivery_status", "VARCHAR(32) NOT NULL DEFAULT 'DELIVERED'"),
        ],
    }

    with target_engine.begin() as conn:
        for table_name, columns in migrations.items():
            if table_name not in existing_tables:
                continue
            current_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_ddl in columns:
                if col_name not in current_cols:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}")
                    )
        if "audit_logs" in existing_tables:
            for idx_name, idx_col in (
                ("ix_audit_logs_created_at", "created_at"),
                ("ix_audit_logs_user_id", "user_id"),
                ("ix_audit_logs_action", "action"),
                ("ix_audit_logs_status", "status"),
                ("ix_audit_logs_username", "username"),
                ("ix_audit_logs_resource", "resource"),
            ):
                conn.execute(
                    text(f"CREATE INDEX IF NOT EXISTS {idx_name} ON audit_logs ({idx_col})")
                )


def get_db() -> Generator[Session, None, None]:
    """
    FastAPI dependency that provides a transactional database session per request,
    closing it automatically when the request completes.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def check_relational_connection() -> Dict[str, Any]:
    """
    Performs a live connectivity test against PostgreSQL / Relational DB.
    """
    dialect = engine.dialect.name
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "status": "connected",
            "dialect": dialect,
            "url": settings.DATABASE_URL.split("@")[-1] if "@" in settings.DATABASE_URL else settings.DATABASE_URL,
            "message": f"Successfully connected to {dialect.upper()} database"
        }
    except Exception as e:
        return {
            "status": "disconnected",
            "dialect": dialect,
            "error": str(e),
            "instructions": "Verify database service is running and DATABASE_URL is correct in .env"
        }
