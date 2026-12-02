import logging
import time
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from app.core.config import settings

logger = logging.getLogger("trustshare.mongodb")

_mongo_client = None
_mongo_db = None
_mongo_down_until: float = 0.0
_COOLDOWN_SECONDS = 30.0


def _mark_down() -> None:
    global _mongo_down_until
    _mongo_down_until = time.monotonic() + _COOLDOWN_SECONDS


def get_mongo_client(respect_cooldown: bool = True):
    global _mongo_client
    if respect_cooldown and time.monotonic() < _mongo_down_until:
        return None
    if _mongo_client is None:
        try:
            from pymongo import MongoClient
            _mongo_client = MongoClient(
                settings.MONGODB_URL,
                serverSelectionTimeoutMS=600,
                connectTimeoutMS=600
            )
        except Exception as e:
            logger.warning(f"Failed to initialize PyMongo client: {e}")
            _mark_down()
            return None
    return _mongo_client


def get_mongo_db(respect_cooldown: bool = True):
    global _mongo_db
    if respect_cooldown and time.monotonic() < _mongo_down_until:
        return None
    if _mongo_db is None:
        client = get_mongo_client(respect_cooldown=respect_cooldown)
        if client:
            try:
                _mongo_db = client[settings.MONGODB_DB_NAME]
            except Exception as e:
                logger.warning(f"Failed to access MongoDB database '{settings.MONGODB_DB_NAME}': {e}")
                _mark_down()
                return None
    return _mongo_db


_indexes_ready = False


def ensure_mongo_indexes() -> bool:
    """Creates idempotent query indexes across TrustShare MongoDB audit collections."""
    global _indexes_ready
    if _indexes_ready or not settings.MONGODB_ENABLED:
        return _indexes_ready
    db = get_mongo_db(respect_cooldown=True)
    if db is None:
        return False
    try:
        for coll_name in ("user_activity_logs", "file_activity_logs", "security_audit_events"):
            coll = db[coll_name]
            coll.create_index([("created_at_utc", -1)])
            coll.create_index([("action", 1)])
            coll.create_index([("user_id", 1)])
            coll.create_index([("file_id", 1)])
        _indexes_ready = True
        return True
    except Exception as e:
        logger.debug(f"MongoDB index creation skipped: {e}")
        return False


def _serialize_mongo_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    serialized = dict(doc)
    if "_id" in serialized:
        serialized["_id"] = str(serialized["_id"])
    return serialized


def insert_mongo_event(collection_name: str, data: Dict[str, Any]) -> Optional[str]:
    """
    Inserts an event document into MongoDB and returns the inserted string ObjectId,
    or None if MongoDB is disabled or unreachable.
    """
    if not settings.MONGODB_ENABLED:
        return None

    try:
        db = get_mongo_db(respect_cooldown=True)
        if db is not None:
            ensure_mongo_indexes()
            doc = {
                **data,
                "created_at_utc": datetime.now(timezone.utc).isoformat(),
            }
            result = db[collection_name].insert_one(doc)
            return str(result.inserted_id)
    except Exception as e:
        _mark_down()
        logger.debug(f"MongoDB event logging skipped (service offline): {e}")
    return None


def log_mongo_event(collection_name: str, data: Dict[str, Any]) -> bool:
    """
    Safely logs an activity or audit event to MongoDB.
    Fails gracefully with short cooldown if MongoDB daemon is unreachable.
    """
    return insert_mongo_event(collection_name, data) is not None


def get_mongo_audit_logs(
    collection_name: str = "security_audit_events",
    limit: int = 50,
    action: Optional[str] = None,
    user_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Queries recent events from MongoDB with optional action/user filters."""
    if not settings.MONGODB_ENABLED:
        return []
    try:
        db = get_mongo_db(respect_cooldown=True)
        if db is None:
            return []
        query: Dict[str, Any] = {}
        if action:
            query["action"] = action.upper().strip()
        if user_id:
            query["user_id"] = user_id
        cursor = db[collection_name].find(query).sort("created_at_utc", -1).limit(limit)
        return [_serialize_mongo_doc(doc) for doc in cursor]
    except Exception as e:
        _mark_down()
        logger.debug(f"MongoDB query skipped: {e}")
        return []


def update_mongo_audit_event(
    collection_name: str,
    event_id: str,
    updates: Dict[str, Any],
) -> bool:
    """Updates fields on an existing MongoDB audit document by ObjectId string."""
    if not settings.MONGODB_ENABLED or not updates:
        return False
    try:
        from bson import ObjectId

        db = get_mongo_db(respect_cooldown=True)
        if db is None:
            return False
        result = db[collection_name].update_one(
            {"_id": ObjectId(event_id)},
            {"$set": {**updates, "updated_at_utc": datetime.now(timezone.utc).isoformat()}},
        )
        return result.matched_count > 0
    except Exception as e:
        _mark_down()
        logger.debug(f"MongoDB update skipped: {e}")
        return False


def delete_mongo_audit_events(
    collection_name: str,
    filter_query: Dict[str, Any],
) -> int:
    """Deletes matching audit documents from a MongoDB collection and returns deleted count."""
    if not settings.MONGODB_ENABLED or not filter_query:
        return 0
    try:
        db = get_mongo_db(respect_cooldown=True)
        if db is None:
            return 0
        query = dict(filter_query)
        if "_id" in query and isinstance(query["_id"], str):
            from bson import ObjectId

            query["_id"] = ObjectId(query["_id"])
        result = db[collection_name].delete_many(query)
        return int(result.deleted_count)
    except Exception as e:
        _mark_down()
        logger.debug(f"MongoDB delete skipped: {e}")
        return 0


def check_mongodb_connection() -> Dict[str, Any]:
    """
    Performs a live ping against MongoDB and returns connection health.
    """
    global _mongo_down_until
    if not settings.MONGODB_ENABLED:
        return {
            "status": "disabled",
            "message": "MongoDB logging is disabled in configuration"
        }

    try:
        client = get_mongo_client(respect_cooldown=False)
        if client is None:
            return {
                "status": "disconnected",
                "error": "PyMongo driver initialization failed",
                "url": settings.MONGODB_URL
            }
        # Ping the server
        client.admin.command('ping')
        _mongo_down_until = 0.0
        return {
            "status": "connected",
            "database": settings.MONGODB_DB_NAME,
            "url": settings.MONGODB_URL,
            "collections": ["user_activity_logs", "file_activity_logs", "security_audit_events"]
        }
    except Exception as e:
        _mark_down()
        return {
            "status": "disconnected",
            "error": str(e),
            "url": settings.MONGODB_URL,
            "instructions": "Start local MongoDB daemon: 'mongod' or run 'docker-compose up -d mongodb'"
        }
