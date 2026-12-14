# TrustShare – Security Implementation Architecture

This document summarizes the verified cryptographic, access-control, auditing, and browser hardening controls active in TrustShare. It omits unimplemented marketing certifications or disabled third-party services.

---

## 1. Cryptographic Confidentiality & Integrity
- **AES-256-GCM at Rest ([encryption.py](../backend/app/core/encryption.py)):** Each stored file payload uses an HKDF-SHA256 per-file derived 256-bit key and 96-bit random nonce inside a `TSENC1` binary envelope bound with associated data (`unique_filename`).
- **SHA-256 Digest Verification ([storage_service.py](../backend/app/services/storage_service.py), [files.py](../backend/app/api/v1/endpoints/files.py)):** Plaintext checksums are streamed on upload and verified automatically before encrypted download, inline preview, or `POST /files/{id}/verify`.
- **AWS S3 Private Object Custody:** Objects reside inside private bucket `trustshare-cibi-k-2026-files` (`ap-south-1`) with SSE `AES256`, anonymous access blocked (`403`), and short-lived SigV4 presigned URLs (`300s`).

## 2. Authentication, RBAC & Session Defense
- **Password Hashing:** `passlib[bcrypt]` salted hashes; plaintext passwords are never logged or returned in API DTOs.
- **JWT Revocation (`revoked_tokens`):** Bearer tokens carry unique `jti` identifiers revoked immediately on `POST /auth/logout`.
- **Role-Based Access Control:** `Admin`, `User`, and read-only `Guest` dependencies (`get_current_user`, `require_admin`, `require_not_guest`) protect routes before execution.
- **Brute-Force Throttling:** Sliding-window failed login throttling enforces `429 Too Many Requests` (`LOGIN_RATE_LIMIT_MAX_ATTEMPTS`).

## 3. Data Isolation, Audit Safety & Web Hardening
- **IDOR Prevention:** File operations, previews, share modifications, personal notifications, and personal activity queries validate ownership or explicit recipient permissions, logging `UNAUTHORIZED_ACCESS` on denials (`403`/`404`).
- **Sensitive Value Redaction (`sanitize_text`):** strips Bearer JWTs, `AKIA...` keys, and `password=` / `secret=` patterns prior to database logging.
- **Immutable Audit Logs:** `PATCH`/`PUT`/`DELETE` requests to `/api/v1/audit-logs/` return `403 Forbidden` and emit an `UNAUTHORIZED_ACCESS` audit event.
- **Safe File Preview Normalization:** `/api/v1/files/{id}/preview` sets `X-Content-Type-Options: nosniff` and serves SVG/HTML/JS MIME types as `text/plain; charset=utf-8` so active scripts cannot execute in the application origin.
- **Search Index Exclusion (`seo.js`):** Authenticated workspace routes and public `?share=<token>` pages apply `<meta name="robots" content="noindex, nofollow">`.
- **Rule-Based Suspicious Activity Detection (`detection_service.py`):** Evaluates 7 deterministic rolling-window thresholds (`300s` default) without claiming machine learning, preventing alert floods via `dedup_key`.
