# TrustShare – Milestone 2 Implementation, Security & Testing Report

**Program:** Infosys Springboard Internship Program  
**Branch:** `Cibi-K`  
**Repository:** `https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System`  
**Status:** Verified Implementation (Local SQLite Active; External DB Daemons Staged for Container/Daemon Execution)

---

## 1. Confirmed Milestone 2 Implementation Scope

Because no separate official Milestone 2 PDF existed in the repository, the following scope was explicitly confirmed and implemented on top of Milestone 1 without breaking any existing workflows:

1. **AES-256 Server-Side Encryption at Rest & Key Management**
2. **Cryptographic Integrity Verification (`POST /api/v1/files/{id}/verify`)**
3. **JWT Token Revocation on Logout (`jti` Tracking) & Brute-Force Login Rate Limiting**
4. **Security Response Headers Middleware & Path-Traversal Hardening**
5. **Extended Sharing Controls (User-to-User Sharing, Shared-with-Me View, Public Web Share Landing, Link Revocation)**
6. **File Lifecycle Completion (Rename, Move Folder, Trash Restore UI)**
7. **Admin Governance & Security Panel (User Activation/Deactivation, Audit Trail Filter, Database/Encryption Diagnostics)**
8. **Non-Destructive Database Schema Migration (`ensure_milestone2_schema`) + Service Cooldown Resilience**

---

## 2. AES-256-GCM Encryption & Security Implementation

- **Encryption Module:** `backend/app/core/encryption.py` (`cryptography 50.0.0`)
- **Algorithm:** Authenticated Encryption with Associated Data (**AES-256-GCM**) using per-file HKDF-SHA256 key derivation (`salt = 16 random bytes`, `nonce = 12 random bytes`, `associated_data = stored_filename`).
- **On-Disk Binary Envelope (`TSENC1`):** `b"TSENC1" || 16B salt || 12B nonce || ciphertext || 16B GCM auth tag`.
- **Key Management:** Master key resolved from `FILE_ENCRYPTION_KEY` environment variable (32-byte URL-safe base64 or 64-char hex). If unset in local development, a random 256-bit key is generated once and stored in gitignored `backend/.trustshare_local.key`. Zero encryption keys are hardcoded in source code or committed to Git.
- **On-the-Fly Decryption & Double Integrity Verification:** Downloads decrypt ciphertext in memory, authenticate the GCM tag, and verify the decrypted plaintext digest against the stored `File.file_hash` (SHA-256).

---

## 3. Database Integration & Environment Honesty

- **Relational Persistence (Active & Verified):** SQLAlchemy ORM runs with safe schema auto-migration (`ensure_milestone2_schema` in `backend/app/core/database.py`), preserving existing Milestone 1 rows while adding Milestone 2 columns (`files.is_encrypted`, `files.encryption_algorithm`, `file_permissions.shared_with_email`, `file_permissions.created_by_user_id`, `file_permissions.is_revoked`, and `revoked_tokens`). Configured cleanly for PostgreSQL via `DATABASE_URL` or local SQLite fallback (`sqlite:///./trustshare.db`).
- **MongoDB & Redis Integration:** Drivers (`pymongo 4.20.2`, `redis 8.2.0`) and `docker-compose.yml` are configured. Both clients use a 30-second cooldown circuit-breaker when external services are offline so application operations stay fast and fall back to SQLite `AuditLog` / `RevokedToken` tables and thread-safe in-memory rate-limit queues.
- **Environment Limitation Observed Locally:** Docker Desktop engine and local PostgreSQL (`5432`), MongoDB (`27017`), and Redis (`6379`) services were not running on the local machine during evaluation. `/api/v1/health/databases` truthfully reports `connected` for SQLite and `disconnected` for MongoDB and Redis until started via `docker-compose up -d`.

---

## 4. Verification & Test Results

### Backend & Security Integration Tests
1. **`python -u test_milestone2.py`** (Live HTTP requests via `httpx` against Uvicorn `127.0.0.1:8000`) — **12/12 PASSED**:
   - Database health, `AES-256-GCM` key readiness & HTTP security headers (`nosniff`, `DENY`)
   - Unauthenticated & invalid JWT rejection (`401`)
   - User registration & JWT Bearer authentication
   - JWT `jti` revocation upon `/auth/logout` (`401` on subsequent reuse)
   - Guest read-only (`403`) & non-admin governance route guards (`403`)
   - Executable file upload blocking (`400`) & `TSENC1` AES-256-GCM encryption at rest (`plaintext not in raw_disk`)
   - On-the-fly decrypted download byte match + live `POST /files/{id}/verify` SHA-256 match
   - Cross-user private file isolation (`404`/`403`)
   - File rename, folder move, soft delete & trash restore
   - Recipient email share, `Shared with Me`, unauthenticated decrypted share download, and immediate revocation (`410 Gone`)
   - Admin governance (`GET /auth/users`, filtered `GET /auth/audit-logs`, `PATCH /auth/users/{id}/status`)
   - Brute-force login rate limiting (`429 Too Many Requests`)
2. **`python -u test_e2e.py`** (Milestone 1 regression + storage encryption checks) — **16/16 PASSED**.

### Frontend Build & Live Browser Verification
- **Production Build:** `npm run build` (`vite build`) succeeded in `5.30s` with zero warnings or errors.
- **Browser UI Tests (`http://127.0.0.1:5173/`):** Verified encrypted upload, lock indicator, File Details & Security drawer + live `Verify Encryption & Integrity Now`, Email/Expiring Share Modal + active link Revoke, unauthenticated Public Shared Link Landing (`/?share=...`) download, Administrator `Shared with Me`, and Admin Governance Panel with `0` console errors and `0` failed network requests.
