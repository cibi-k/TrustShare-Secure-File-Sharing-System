from fastapi import APIRouter
from app.core.database import check_relational_connection
from app.core.mongodb import check_mongodb_connection
from app.core.redis_client import check_redis_connection
from app.core.config import settings

router = APIRouter()

@router.get("/databases")
def get_database_health():
    """
    Health check endpoint for all three required databases:
    1. PostgreSQL (Relational - Users, Files, Metadata)
    2. MongoDB (Document - Activity Logs & Security Audits)
    3. Redis (Cache & Session Store)
    """
    relational = check_relational_connection()
    mongo = check_mongodb_connection()
    redis_health = check_redis_connection()

    all_connected = (
        relational.get("status") == "connected" and
        mongo.get("status") in ["connected", "disabled"] and
        redis_health.get("status") in ["connected", "disabled"]
    )

    return {
        "status": "healthy" if all_connected else "degraded",
        "service": settings.PROJECT_NAME,
        "databases": {
            "relational_postgresql": relational,
            "document_mongodb": mongo,
            "cache_redis": redis_health
        }
    }
