from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from typing import Generator, Dict, Any
from app.core.config import settings

# Configure connection arguments based on database engine
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    echo=False
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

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
