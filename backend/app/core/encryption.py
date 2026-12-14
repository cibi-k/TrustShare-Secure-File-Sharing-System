"""
Server-side AES-256-GCM file encryption and key management utilities.

Binary envelope layout (TSENC1):
  [0..6)   magic = b"TSENC1"
  [6..22)  hkdf_salt (16 random bytes)
  [22..34) gcm_nonce (12 random bytes)
  [34..)   AES-256-GCM ciphertext + 16-byte authentication tag
"""

import base64
import binascii
import os
import secrets
import threading
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from app.core.config import settings

ENVELOPE_MAGIC = b"TSENC1"
SALT_LEN = 16
NONCE_LEN = 12
HEADER_LEN = len(ENVELOPE_MAGIC) + SALT_LEN + NONCE_LEN
ENCRYPTION_ALGORITHM = "AES-256-GCM"

_key_lock = threading.Lock()
_cached_master_key: bytes | None = None


def _decode_key_material(raw_value: str) -> bytes:
    """Decode a 32-byte key from URL-safe base64, standard base64, or hex."""
    candidate = raw_value.strip()
    if len(candidate) == 64:
        try:
            decoded_hex = bytes.fromhex(candidate)
            if len(decoded_hex) == 32:
                return decoded_hex
        except ValueError:
            pass

    try:
        padded = candidate + "=" * (-len(candidate) % 4)
        decoded = base64.urlsafe_b64decode(padded.encode("ascii"))
        if len(decoded) == 32:
            return decoded
    except (binascii.Error, ValueError):
        pass

    raise ValueError(
        "FILE_ENCRYPTION_KEY must decode to exactly 32 bytes (URL-safe base64 or 64-char hex)."
    )


def get_master_key() -> bytes:
    """
    Resolve the 256-bit master encryption key cleanly from FILE_ENCRYPTION_KEY (required in production)
    or local dev keyfile in development. Never silently generates a new key in production.
    """
    global _cached_master_key
    with _key_lock:
        if _cached_master_key is not None:
            return _cached_master_key

        if settings.FILE_ENCRYPTION_KEY and settings.FILE_ENCRYPTION_KEY.strip():
            _cached_master_key = _decode_key_material(settings.FILE_ENCRYPTION_KEY)
            return _cached_master_key

        if settings.is_production:
            raise RuntimeError(
                "Missing required FILE_ENCRYPTION_KEY in production mode (ENVIRONMENT=production). "
                "Refusing to fall back to ephemeral key generation to protect encrypted file custody."
            )

        key_path = settings.LOCAL_KEY_FILE
        if os.path.exists(key_path):
            with open(key_path, "r", encoding="utf-8") as kf:
                stored = kf.read().strip()
            _cached_master_key = _decode_key_material(stored)
            return _cached_master_key

        # Local zero-config development only: generate a fresh CSPRNG 256-bit key outside git
        os.makedirs(os.path.dirname(key_path), exist_ok=True)
        new_key = secrets.token_bytes(32)
        encoded = base64.urlsafe_b64encode(new_key).decode("ascii")
        with open(key_path, "w", encoding="utf-8") as kf:
            kf.write(encoded)
        try:
            os.chmod(key_path, 0o600)
        except OSError:
            pass
        _cached_master_key = new_key
        return _cached_master_key


def _derive_file_key(master_key: bytes, salt: bytes) -> bytes:
    """Derive a unique 256-bit per-file key using HKDF-SHA256."""
    hkdf = HKDF(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        info=b"trustshare-milestone2-aes256-gcm",
    )
    return hkdf.derive(master_key)


def encrypt_bytes(plaintext: bytes, associated_data: bytes = b"") -> bytes:
    """Encrypt raw bytes using AES-256-GCM with per-file salt and 96-bit nonce."""
    master_key = get_master_key()
    salt = os.urandom(SALT_LEN)
    nonce = os.urandom(NONCE_LEN)
    file_key = _derive_file_key(master_key, salt)
    ciphertext = AESGCM(file_key).encrypt(nonce, plaintext, associated_data or None)
    return ENVELOPE_MAGIC + salt + nonce + ciphertext


def decrypt_bytes(blob: bytes, associated_data: bytes = b"") -> bytes:
    """Decrypt TSENC1 AES-256-GCM envelope and verify authentication tag."""
    if not is_encrypted_blob(blob) or len(blob) < HEADER_LEN + 16:
        raise ValueError("Invalid or corrupted encrypted file envelope.")

    salt = blob[len(ENVELOPE_MAGIC) : len(ENVELOPE_MAGIC) + SALT_LEN]
    nonce = blob[len(ENVELOPE_MAGIC) + SALT_LEN : HEADER_LEN]
    ciphertext = blob[HEADER_LEN:]

    master_key = get_master_key()
    file_key = _derive_file_key(master_key, salt)
    try:
        return AESGCM(file_key).decrypt(nonce, ciphertext, associated_data or None)
    except InvalidTag as exc:
        raise ValueError("AES-256-GCM authentication tag verification failed.") from exc


def is_encrypted_blob(blob: bytes) -> bool:
    """Check whether stored bytes carry the TrustShare TSENC1 encryption header."""
    return isinstance(blob, (bytes, bytearray)) and bytes(blob).startswith(ENVELOPE_MAGIC)
