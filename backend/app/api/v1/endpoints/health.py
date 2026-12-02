from fastapi import APIRouter
from app.core.database import check_relational_connection
from app.core.mongodb import check_mongodb_connection
from app.core.redis_client import check_redis_connection
from app.core.encryption import ENCRYPTION_ALGORITHM, get_master_key
from app.core.config import settings
from app.services.storage_service import check_storage_health

router = APIRouter()

@router.get("/databases")
def get_database_health():
    """
    Health check endpoint for all three required databases, encryption engine, and storage tier:
    1. PostgreSQL / Relational (Users, Files, Metadata)
    2. MongoDB (Document - Activity Logs & Security Audits)
    3. Redis (Cache & Session Store)
    4. Storage Engine (Local Disk / AWS S3)
    """
    relational = check_relational_connection()
    mongo = check_mongodb_connection()
    redis_health = check_redis_connection()
    storage_health = check_storage_health()

    key_ready = False
    if settings.ENCRYPTION_ENABLED:
        try:
            key_ready = len(get_master_key()) == 32
        except Exception:
            key_ready = False

    all_connected = (
        relational.get("status") == "connected" and
        mongo.get("status") in ["connected", "disabled"] and
        redis_health.get("status") in ["connected", "disabled"]
    )

    return {
        "status": "healthy" if all_connected else "degraded",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "encryption": {
            "enabled": settings.ENCRYPTION_ENABLED,
            "algorithm": ENCRYPTION_ALGORITHM if settings.ENCRYPTION_ENABLED else "NONE",
            "key_ready": key_ready,
        },
        "databases": {
            "relational_postgresql": relational,
            "document_mongodb": mongo,
            "cache_redis": redis_health
        },
        "storage": storage_health,
    }
