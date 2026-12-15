import hashlib
import ipaddress
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Union, Optional, Dict
from urllib.parse import urlparse
from fastapi import HTTPException, Request, status
from jose import jwt
from passlib.context import CryptContext
from app.core.config import settings

# Setup password hashing algorithm (Bcrypt)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

_INSECURE_SECRET_MARKERS = (
    "trustshare_development_super_secret_jwt_key_2026_change_in_production",
    "trustshare_docker_secure_key_2026",
    "change_in_production",
    "changeme",
    "dev_secret",
    "your-secret-key",
)


def validate_production_security() -> None:
    """Fail startup safely in production if SECRET_KEY is missing, short, or a known placeholder."""
    if not settings.is_production:
        return

    raw_secret = (settings.SECRET_KEY or "").strip()
    lower_secret = raw_secret.lower()
    if len(raw_secret) < 32 or any(marker in lower_secret for marker in _INSECURE_SECRET_MARKERS):
        raise RuntimeError(
            "Production startup blocked: configure a strong, unique SECRET_KEY (>= 32 random characters)."
        )


def generate_opaque_token(nbytes: int = 48) -> str:
    """Generate a high-entropy URL-safe opaque token."""
    return secrets.token_urlsafe(nbytes)


def hash_opaque_token(token: str) -> str:
    """Compute SHA-256 hex digest of an opaque token for safe database storage."""
    return hashlib.sha256((token or "").encode("utf-8")).hexdigest()


def is_trusted_origin(origin: Optional[str]) -> bool:
    """Validate an Origin URL against configured CORS allowlist and optional regex."""
    if not origin:
        return False
    clean = origin.strip().rstrip("/")
    allowed = {o.strip().rstrip("/") for o in settings.CORS_ORIGINS if o and o.strip()}
    if settings.FRONTEND_URL and settings.FRONTEND_URL.strip():
        allowed.add(settings.FRONTEND_URL.strip().rstrip("/"))
    if clean in allowed:
        return True
    if settings.CORS_ORIGIN_REGEX:
        try:
            if re.fullmatch(settings.CORS_ORIGIN_REGEX, clean):
                return True
        except re.error:
            return False
    return False


def verify_cookie_csrf_origin(request: Request) -> None:
    """
    Validate Origin/Referer and custom CSRF header for cookie-authenticated auth endpoints
    (/auth/refresh and /auth/logout).
    """
    origin = request.headers.get("origin")
    referer = request.headers.get("referer")
    sec_fetch_site = (request.headers.get("sec-fetch-site") or "").strip().lower()
    csrf_header = (request.headers.get("x-trustshare-csrf") or "").strip()

    candidate_origin = None
    if origin:
        candidate_origin = origin.strip().rstrip("/")
    elif referer:
        parsed = urlparse(referer)
        if parsed.scheme and parsed.netloc:
            candidate_origin = f"{parsed.scheme}://{parsed.netloc}".rstrip("/")

    if candidate_origin and not is_trusted_origin(candidate_origin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Untrusted origin blocked by CSRF protection.",
        )

    is_browser_ctx = bool(
        sec_fetch_site
        or "mozilla" in (request.headers.get("user-agent") or "").lower()
    )
    if (settings.is_production or is_browser_ctx or sec_fetch_site == "cross-site") and not csrf_header:
        # In browser contexts or production cookie flows, require custom non-simple header + trusted origin
        if settings.is_production and not candidate_origin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Origin and CSRF validation required for cookie session requests.",
            )
        if sec_fetch_site == "cross-site" or (candidate_origin and not csrf_header):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Missing anti-CSRF request header.",
            )


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plain password against the stored bcrypt hash."""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Generates a secure bcrypt hash for a given plain password."""
    return pwd_context.hash(password)


def create_access_token(
    subject: Union[str, Any], expires_delta: Optional[timedelta] = None
) -> str:
    """Creates a signed JSON Web Token (JWT) with unique jti and expiration."""
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )

    to_encode = {
        "exp": expire,
        "sub": str(subject),
        "jti": uuid.uuid4().hex,
    }
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decodes and validates JWT signature and expiration."""
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


def _is_trusted_proxy_ip(ip_str: str) -> bool:
    raw = (ip_str or "").strip()
    if not raw or raw == "testclient":
        return False
    try:
        ip_obj = ipaddress.ip_address(raw)
    except ValueError:
        return False

    for entry in (settings.TRUSTED_PROXY_IPS or "").split(","):
        token = entry.strip()
        if not token or token == "*":
            continue
        try:
            net = ipaddress.ip_network(token, strict=False)
            if ip_obj in net:
                return True
        except ValueError:
            continue
    return False


def get_trusted_client_ip(request: Optional[Request]) -> Optional[str]:
    """
    Resolves client IP safely without blindly trusting client-spoofed X-Forwarded-For.
    Only inspects X-Forwarded-For from right to left when the direct socket peer
    belongs to TRUSTED_PROXY_IPS, skipping trusted proxy hops and rejecting non-IP values.
    """
    if request is None:
        return None
    peer = getattr(getattr(request, "client", None), "host", None)
    if not peer:
        return None
    peer_clean = peer.strip()

    if _is_trusted_proxy_ip(peer_clean) and getattr(request, "headers", None):
        xff = request.headers.get("x-forwarded-for")
        if xff:
            parts = [p.strip() for p in xff.split(",") if p.strip()]
            for candidate in reversed(parts):
                try:
                    ipaddress.ip_address(candidate)
                except ValueError:
                    break
                if not _is_trusted_proxy_ip(candidate):
                    return candidate[:45]

    return peer_clean[:45]
