import logging
import time
from typing import Dict, Any, Optional
from app.core.config import settings

logger = logging.getLogger("trustshare.redis")

_redis_client = None
_redis_down_until: float = 0.0
_COOLDOWN_SECONDS = 30.0


def _is_in_cooldown() -> bool:
    return time.monotonic() < _redis_down_until


def _mark_down() -> None:
    global _redis_down_until
    _redis_down_until = time.monotonic() + _COOLDOWN_SECONDS


def get_redis_client(respect_cooldown: bool = True):
    global _redis_client
    if respect_cooldown and _is_in_cooldown():
        return None
    if _redis_client is None:
        try:
            import redis
            _redis_client = redis.Redis.from_url(
                settings.REDIS_URL,
                socket_timeout=0.6,
                socket_connect_timeout=0.6,
                decode_responses=True
            )
        except Exception as e:
            logger.warning(f"Failed to initialize Redis client: {e}")
            _mark_down()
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
        _mark_down()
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
        _mark_down()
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
        _mark_down()
        logger.debug(f"Redis delete failed: {e}")
    return False


def set_json_cache(key: str, payload: Any, expire_seconds: int = 300) -> bool:
    """Serializes JSON payload into Redis with TTL."""
    import json

    return set_cache(key, json.dumps(payload), expire_seconds=expire_seconds)


def get_json_cache(key: str) -> Optional[Any]:
    """Deserializes JSON payload from Redis, returning None on miss or error."""
    import json

    raw = get_cache(key)
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def get_cache_ttl(key: str) -> Optional[int]:
    """Returns remaining TTL in seconds for a Redis key, or None if unavailable."""
    if not settings.REDIS_ENABLED:
        return None
    try:
        r = get_redis_client()
        if r:
            return int(r.ttl(key))
    except Exception as e:
        _mark_down()
        logger.debug(f"Redis TTL check failed: {e}")
    return None


def increment_counter(key: str, amount: int = 1, expire_seconds: Optional[int] = None) -> Optional[int]:
    """Atomically increments a Redis integer counter with optional expiry."""
    if not settings.REDIS_ENABLED:
        return None
    try:
        r = get_redis_client()
        if r:
            val = int(r.incrby(key, amount))
            if expire_seconds is not None and expire_seconds > 0:
                r.expire(key, expire_seconds)
            return val
    except Exception as e:
        _mark_down()
        logger.debug(f"Redis incr failed: {e}")
    return None


def get_counter(key: str) -> Optional[int]:
    """Reads an integer counter from Redis, returning 0 if unset or None if offline."""
    if not settings.REDIS_ENABLED:
        return None
    try:
        r = get_redis_client()
        if r:
            val = r.get(key)
            return int(val) if val is not None else 0
    except Exception as e:
        _mark_down()
        logger.debug(f"Redis counter read failed: {e}")
    return None


def mark_redis_unavailable() -> None:
    _mark_down()


def check_redis_connection() -> Dict[str, Any]:
    """
    Performs a live ping against Redis and returns connection health.
    """
    global _redis_down_until
    if not settings.REDIS_ENABLED:
        return {
            "status": "disabled",
            "message": "Redis caching is disabled in configuration"
        }

    try:
        r = get_redis_client(respect_cooldown=False)
        if r is None:
            return {
                "status": "disconnected",
                "error": "Redis driver initialization failed",
                "url": settings.REDIS_URL
            }
        ping_result = r.ping()
        _redis_down_until = 0.0
        return {
            "status": "connected" if ping_result else "unresponsive",
            "url": settings.REDIS_URL,
            "ping": ping_result
        }
    except Exception as e:
        _mark_down()
        return {
            "status": "disconnected",
            "error": str(e),
            "url": settings.REDIS_URL,
            "instructions": "Start local Redis daemon: 'redis-server' or run 'docker-compose up -d redis'"
        }
