import logging
from typing import Dict, Any, Optional
from app.core.config import settings

logger = logging.getLogger("trustshare.redis")

_redis_client = None

def get_redis_client():
    global _redis_client
    if _redis_client is None:
        try:
            import redis
            _redis_client = redis.Redis.from_url(
                settings.REDIS_URL,
                socket_timeout=1.5,
                socket_connect_timeout=1.5,
                decode_responses=True
            )
        except Exception as e:
            logger.warning(f"Failed to initialize Redis client: {e}")
            return None
    return _redis_client

def set_cache(key: str, value: str, expire_seconds: int = 300) -> bool:
    """Stores key-value pair in Redis with TTL expiration."""
    if not settings.REDIS_ENABLED:
        return False
    try:
        r = get_redis_client()
        if r:
            return bool(r.set(key, value, ex=expire_seconds))
    except Exception as e:
        logger.debug(f"Redis set failed (cache miss fallback): {e}")
    return False

def get_cache(key: str) -> Optional[str]:
    """Retrieves cached value from Redis."""
    if not settings.REDIS_ENABLED:
        return None
    try:
        r = get_redis_client()
        if r:
            return r.get(key)
    except Exception as e:
        logger.debug(f"Redis get failed: {e}")
    return None

def delete_cache(key: str) -> bool:
    """Invalidates cached key."""
    if not settings.REDIS_ENABLED:
        return False
    try:
        r = get_redis_client()
        if r:
            return bool(r.delete(key))
    except Exception as e:
        logger.debug(f"Redis delete failed: {e}")
    return False

def check_redis_connection() -> Dict[str, Any]:
    """
    Performs a live ping against Redis and returns connection health.
    """
    if not settings.REDIS_ENABLED:
        return {
            "status": "disabled",
            "message": "Redis caching is disabled in configuration"
        }

    try:
        r = get_redis_client()
        if r is None:
            return {
                "status": "disconnected",
                "error": "Redis driver initialization failed",
                "url": settings.REDIS_URL
            }
        ping_result = r.ping()
        return {
            "status": "connected" if ping_result else "unresponsive",
            "url": settings.REDIS_URL,
            "ping": ping_result
        }
    except Exception as e:
        return {
            "status": "disconnected",
            "error": str(e),
            "url": settings.REDIS_URL,
            "instructions": "Start local Redis daemon: 'redis-server' or run 'docker-compose up -d redis'"
        }
