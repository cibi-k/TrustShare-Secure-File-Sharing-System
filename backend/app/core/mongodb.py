import logging
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from app.core.config import settings

logger = logging.getLogger("trustshare.mongodb")

_mongo_client = None
_mongo_db = None

def get_mongo_client():
    global _mongo_client
    if _mongo_client is None:
        try:
            from pymongo import MongoClient
            _mongo_client = MongoClient(
                settings.MONGODB_URL,
                serverSelectionTimeoutMS=1500,  # 1.5 second connection timeout
                connectTimeoutMS=1500
            )
        except Exception as e:
            logger.warning(f"Failed to initialize PyMongo client: {e}")
            return None
    return _mongo_client

def get_mongo_db():
    global _mongo_db
    if _mongo_db is None:
        client = get_mongo_client()
        if client:
            try:
                _mongo_db = client[settings.MONGODB_DB_NAME]
            except Exception as e:
                logger.warning(f"Failed to access MongoDB database '{settings.MONGODB_DB_NAME}': {e}")
                return None
    return _mongo_db

def log_mongo_event(collection_name: str, data: Dict[str, Any]) -> bool:
    """
    Safely logs an activity or audit event to MongoDB.
    Fails gracefully if MongoDB daemon is unreachable.
    """
    if not settings.MONGODB_ENABLED:
        return False
    
    try:
        db = get_mongo_db()
        if db is not None:
            doc = {
                **data,
                "created_at_utc": datetime.now(timezone.utc).isoformat()
            }
            db[collection_name].insert_one(doc)
            return True
    except Exception as e:
        logger.debug(f"MongoDB event logging skipped (service offline): {e}")
    return False

def check_mongodb_connection() -> Dict[str, Any]:
    """
    Performs a live ping against MongoDB and returns connection health.
    """
    if not settings.MONGODB_ENABLED:
        return {
            "status": "disabled",
            "message": "MongoDB logging is disabled in configuration"
        }

    try:
        client = get_mongo_client()
        if client is None:
            return {
                "status": "disconnected",
                "error": "PyMongo driver initialization failed",
                "url": settings.MONGODB_URL
            }
        # Ping the server
        client.admin.command('ping')
        return {
            "status": "connected",
            "database": settings.MONGODB_DB_NAME,
            "url": settings.MONGODB_URL,
            "collections": ["user_activity_logs", "file_activity_logs", "security_audit_events"]
        }
    except Exception as e:
        return {
            "status": "disconnected",
            "error": str(e),
            "url": settings.MONGODB_URL,
            "instructions": "Start local MongoDB daemon: 'mongod' or run 'docker-compose up -d mongodb'"
        }
