"""
Google OAuth 2.0 ID Token Verification Service (Stage 3).

Uses google.oauth2.id_token.verify_oauth2_token against Google's official JWKS keys
to validate RSA signature, exact audience (GOOGLE_CLIENT_ID), issuer, expiry, subject,
verified email claim, and cryptographic nonce/state binding.
"""

from datetime import datetime, timedelta, timezone
import hmac
import secrets
import uuid
from typing import Any, Dict, Optional

from fastapi import HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.revoked_token import RevokedToken

_VALID_GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
_google_transport_request = google_requests.Request()


def issue_google_oauth_challenge() -> Dict[str, Any]:
    """Issues a short-lived signed state + nonce challenge for GIS ID token verification."""
    state = secrets.token_urlsafe(24)
    nonce = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    ttl_seconds = 300
    payload = {
        "typ": "google_oauth_challenge",
        "jti": uuid.uuid4().hex,
        "state": state,
        "nonce": nonce,
        "iat": int(now.timestamp()),
        "exp": now + timedelta(seconds=ttl_seconds),
    }
    challenge_token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return {
        "client_id": settings.GOOGLE_CLIENT_ID.strip(),
        "configured": settings.is_google_oauth_configured,
        "state": state,
        "nonce": nonce,
        "challenge_token": challenge_token,
        "expires_in": ttl_seconds,
    }


def validate_google_oauth_challenge(
    *,
    db: Optional[Session],
    challenge_token: Optional[str],
    state: Optional[str],
    id_token_nonce: Optional[str],
) -> None:
    """
    Validates signed OAuth state and cryptographic nonce when challenge flow or nonce claim is present,
    preventing CSRF and replay attacks against ID tokens.
    """
    if not challenge_token and not state and not id_token_nonce:
        return

    if not challenge_token or not state:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid OAuth state or missing Google challenge token.",
        )

    try:
        challenge_claims = jwt.decode(
            challenge_token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google sign-in challenge expired or invalid. Please try again.",
        ) from exc

    if challenge_claims.get("typ") != "google_oauth_challenge":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google challenge token type.",
        )

    expected_state = challenge_claims.get("state") or ""
    expected_nonce = challenge_claims.get("nonce") or ""
    if not hmac.compare_digest(expected_state, state):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google OAuth state mismatch.",
        )

    # Single-use replay protection on challenge jti (consume before nonce check so probes cannot reuse challenge)
    challenge_jti = challenge_claims.get("jti")
    if db is not None and challenge_jti:
        if db.query(RevokedToken).filter(RevokedToken.jti == challenge_jti).first():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google authentication challenge was already consumed.",
            )
        db.add(RevokedToken(jti=challenge_jti, user_id=None))
        db.commit()

    if not id_token_nonce or not hmac.compare_digest(expected_nonce, str(id_token_nonce)):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google OAuth nonce verification failed.",
        )


def verify_google_id_token(
    *,
    credential: str,
    db: Optional[Session] = None,
    state: Optional[str] = None,
    challenge_token: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Cryptographically verifies a Google ID token and validates issuer, audience, expiry,
    verified email, subject (`sub`), and optional nonce/state challenge.
    """
    client_id = settings.GOOGLE_CLIENT_ID.strip()
    if not client_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google authentication is not configured on the backend (GOOGLE_CLIENT_ID missing).",
        )

    try:
        claims = google_id_token.verify_oauth2_token(
            credential,
            _google_transport_request,
            audience=client_id,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired Google ID token: {str(exc)}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to verify Google identity keys at this time.",
        ) from exc

    issuer = (claims.get("iss") or "").strip()
    if issuer not in _VALID_GOOGLE_ISSUERS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Untrusted Google token issuer.",
        )

    aud = claims.get("aud")
    if isinstance(aud, list):
        aud_valid = client_id in aud
    else:
        aud_valid = isinstance(aud, str) and hmac.compare_digest(aud.strip(), client_id)
    if not aud_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience mismatch.",
        )

    exp_claim = claims.get("exp")
    if exp_claim is not None:
        try:
            if float(exp_claim) <= datetime.now(timezone.utc).timestamp():
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Google ID token has expired.",
                )
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google ID token has an invalid expiration claim.",
            )

    google_sub = (claims.get("sub") or "").strip()
    if not google_sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token is missing required subject identifier.",
        )

    if claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email address is not verified.",
        )

    email = (claims.get("email") or "").strip().lower()
    if not email or "@" not in email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google ID token is missing a valid email address.",
        )

    validate_google_oauth_challenge(
        db=db,
        challenge_token=challenge_token,
        state=state,
        id_token_nonce=claims.get("nonce"),
    )

    display_name = (claims.get("name") or "").strip()
    if len(display_name) < 2:
        display_name = email.split("@", 1)[0][:80]

    return {
        "sub": google_sub,
        "email": email,
        "name": display_name,
        "email_verified": True,
        "iss": issuer,
    }


def issue_google_onboarding_token(*, google_claims: Dict[str, Any]) -> str:
    """Issues a short-lived single-use signed token carrying verified Google identity claims for account onboarding."""
    now = datetime.now(timezone.utc)
    payload = {
        "typ": "google_onboarding",
        "jti": uuid.uuid4().hex,
        "sub": google_claims["sub"],
        "email": google_claims["email"],
        "name": google_claims["name"],
        "email_verified": True,
        "iat": int(now.timestamp()),
        "exp": now + timedelta(minutes=10),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def verify_google_onboarding_token(
    *,
    db: Session,
    onboarding_token: str,
) -> Dict[str, Any]:
    """Validates a signed Google onboarding token and ensures it has not expired or already been redeemed."""
    try:
        claims = jwt.decode(
            onboarding_token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google onboarding session expired or invalid. Please sign in with Google again.",
        ) from exc

    if claims.get("typ") != "google_onboarding" or claims.get("email_verified") is not True:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google onboarding token claims.",
        )

    jti = (claims.get("jti") or "").strip()
    google_sub = (claims.get("sub") or "").strip()
    email = (claims.get("email") or "").strip().lower()
    if not jti or not google_sub or not email or "@" not in email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google onboarding token is incomplete.",
        )

    if db.query(RevokedToken).filter(RevokedToken.jti == jti).first():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This Google onboarding session was already completed. Please sign in directly.",
        )

    display_name = (claims.get("name") or "").strip()
    if len(display_name) < 2:
        display_name = email.split("@", 1)[0][:80]

    return {
        "jti": jti,
        "sub": google_sub,
        "email": email,
        "name": display_name,
        "email_verified": True,
    }


def consume_google_onboarding_token(
    *,
    db: Session,
    jti: str,
    user_id: Optional[str] = None,
    commit: bool = False,
) -> None:
    """Marks a single-use Google onboarding JTI as consumed so it cannot be replayed."""
    if not db.query(RevokedToken).filter(RevokedToken.jti == jti).first():
        db.add(RevokedToken(jti=jti, user_id=user_id))
        if commit:
            db.commit()
