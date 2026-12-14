# TrustShare – System Architecture
**Infosys Springboard Internship Program**  
**Project:** TrustShare – Secure File-Sharing System  
**Milestone:** Milestone 2 Updated Architecture (Encryption, Revocation, Sharing & Governance)  

---

## 1. Architectural Philosophy & Overview

**TrustShare** is an enterprise-grade digital collaboration platform designed with a **Decoupled 3-Tier Architecture**. The architecture emphasizes defense-in-depth security, strict role governance, modular storage abstraction, and high-performance asynchronous request handling.

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Presentation Layer (Frontend)"]
        UI["React 18 SPA (Vite + Tailwind CSS)"]
        State["Auth Context & Local Storage JWT"]
        AxiosClient["Axios HTTP Client + Auth Interceptors"]
        UI --> State
        State --> AxiosClient
    end

    subgraph GatewayLayer ["2. Application & API Layer (FastAPI)"]
        FastAPI["FastAPI Application Server (Python 3.12)"]
        CORSMw["CORS & Request Security Middleware"]
        RBACGuard["RBAC & JWT Authentication Guard"]
        APIRouter["API v1 Routers (/auth, /files, /folders, /dashboard, /health)"]
        
        AxiosClient -->|"HTTPS / REST (Bearer JWT)"| CORSMw
        CORSMw --> RBACGuard
        RBACGuard --> APIRouter
    end

    subgraph ServiceLayer ["3. Business Logic & Modular Abstraction"]
        AuthSvc["Auth & Security Service (Bcrypt + JWT)"]
        FileSvc["File & Hierarchy Management Service"]
        StorageEngine["Modular Storage Provider (AWS S3 + Local Fallback)"]
        
        APIRouter --> AuthSvc
        APIRouter --> FileSvc
        FileSvc --> StorageEngine
    end

    subgraph PersistenceLayer ["4. Multi-Tier Persistence & Caching"]
        PostgresDB[("PostgreSQL 17 Primary DB\n(Users, Folders, Files, Permissions)")]
        MongoDB[("MongoDB Document Store\n(Audit & Activity Logs - Offline Fallback)")]
        RedisCache[("Redis In-Memory Cache\n(Sessions & Analytics - Offline Fallback)")]
        DiskStorage[("AWS S3 Private Bucket (ap-south-1)\n+ Local Encrypted Vault")]
        
        FileSvc -->|"SQLAlchemy ORM"| PostgresDB
        FileSvc -.->|"Async Document Log"| MongoDB
        AuthSvc -.->|"Session & Cache"| RedisCache
        StorageEngine -->|"SHA-256 Stream"| DiskStorage
    end
```

---

## 2. Layer-by-Layer Architectural Decomposition

### 2.1 Presentation Tier (Frontend)
- **Framework:** React 18 Single Page Application (SPA) bundled with Vite (`frontend/vercel.json` configured for Vercel SPA routing & security headers) with lazy-loaded route chunks for monitoring, governance, settings, and file preview modals.
- **Design System (`UI_DESIGN_SYSTEM.md`):** Classic Editorial × Green Liquid Glass Morphism pairing `Newsreader` serif headings, `Plus Jakarta Sans`/`Inter` body typography, and `JetBrains Mono` metadata over a light `#F7F8FA` editorial canvas with `#0B2418` smoked glass and frosted `#DCFCE7`/`#166534` panels.
- **Interaction & Navigation Architecture:** Shared-element liquid pill indicator (`Sidebar.jsx`), View Transitions (`document.startViewTransition` with `prefers-reduced-motion`), native top-layer `<dialog>` modals, non-blocking `SplitConfirmButton` destructive controls, and private-route `<meta name="robots" content="noindex, nofollow">` governance.
- **Client State & Security:** JWT tokens are maintained in client local storage with automatic Axios interceptors injecting `Authorization: Bearer <token>` into outbound requests (`VITE_API_URL` configured for production deployment). Automatic 401 interception flushes invalid sessions.

### 2.2 Application Tier (FastAPI Backend)
- **Framework:** Python 3.12 with FastAPI for native asynchronous request handling, OpenAPI auto-documentation (`/docs`), and dependency injection.
- **Input Validation:** Strict Pydantic v2 data models for all inbound and outbound DTOs, preventing injection and malformed payloads.
- **Role-Based Access Control (RBAC):** Route-level dependency guards (`get_current_user`, `require_admin`, `require_not_guest`) enforcing authorization before controller logic executes.

### 2.3 Modular Storage Provider Pattern
TrustShare implements the **Strategy Pattern** for physical storage via an abstract base class (`StorageProvider` in `backend/app/services/storage_service.py`):
- **`S3StorageProvider` (`boto3`):** Active cloud storage provider targeting private bucket `trustshare-cibi-k-2026-files` (`ap-south-1` via `AWS_PROFILE=trustshare-dev` locally or env credentials in container deployments). Encrypts bytes with `AES-256-GCM` (`TSENC1`) prior to S3 `PutObject` with `ServerSideEncryption="AES256"`, regional `https://s3.<region>.amazonaws.com` SigV4 presigned URLs, and deletion cleanup.
- **`LocalStorageProvider`:** Stores `TSENC1`-encrypted assets in `backend/storage_root/` with UUID filenames and path-traversal protection; per-file `files.storage_provider` routing preserves downloads for previously stored local files alongside S3 files.
- **Integrity Verification:** Every upload streams chunks directly through a `hashlib.sha256()` hasher to compute a 64-character hexadecimal digest recorded in PostgreSQL.

---

## 3. Multi-Database Architecture

| Database Engine | Primary Responsibility | Justification |
|---|---|---|
| **PostgreSQL (SQLAlchemy)** | Relational entities: Users, Roles, Folders, File Metadata, File Permissions, Audit History. | Strong ACID compliance, foreign key constraints, cascading deletions. |
| **MongoDB (PyMongo)** | High-throughput structured document logs: `user_activity_logs`, `file_activity_logs`, `security_audit_events`. | Flexible schema for diverse event telemetry, time-series analysis, and decoupled auditing. |
| **Redis (redis-py)** | Ephemeral cache, token session tracking, rate-limiting counters. | Sub-millisecond in-memory response times, automatic TTL key expiration. |

---

## 4. Security Architecture (Milestone 1 & Milestone 2)

1. **Password Hashing:** Passlib with `bcrypt` (12 rounds of salt). Plaintext passwords never enter the persistence layer.
2. **Stateless JWT Authorization & Logout Revocation:** Tokens signed using HS256 with unique `jti`, `sub`, and expiration timestamps. `POST /auth/logout` revokes active `jti` entries via Redis + persistent `revoked_tokens` table.
3. **Brute-Force Rate Limiting & Security Headers:** `POST /auth/login` enforces sliding-window IP/email rate limiting (`429 Too Many Requests`), and FastAPI security middleware injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
4. **AES-256-GCM Server-Side Encryption at Rest:** `app/core/encryption.py` derives unique per-file 256-bit subkeys via HKDF-SHA256 from `FILE_ENCRYPTION_KEY` (or gitignored local keyfile `.trustshare_local.key`), encrypting disk payloads inside a `TSENC1` binary envelope (`magic + 16B salt + 12B nonce + AES-GCM ciphertext + 16B tag`). Files are decrypted in memory and SHA-256 verified upon download or `POST /files/{id}/verify`.
5. **Defense Against Traversal Attacks:** Physical filenames are generated as UUID hex strings (`uuid4().hex + ext`) verified with `os.path.commonpath`.
6. **File Type Allowlist & Storage Quota Enforcement:** Inbound uploads validate 30+ safe extensions (blocking executables), enforce `50 MB` max upload size, and check cumulative user storage quotas (`1 GB` default).
7. **Share Access Governance:** File shares support target user email (`Shared with Me`), link expiration (`24h`–`30d`), permission levels (`viewer` / `editor`), public web preview (`/?share=<token>`), and immediate owner revocation (`DELETE /files/shares/{permission_id}`).

---

## 5. Milestone 3 Monitoring, Reporting, Analytics & Detection Architecture

- **Unified Activity & Audit Pipeline (`audit_service.py`):** Auth, RBAC, folder, and file routes emit sanitized events once per HTTP request (`request.state` deduplication) into PostgreSQL `audit_logs`, using isolated transactions when security denials abort the request (`401`/`403`/`404`).
- **Suspicious Activity Detection Engine (`detection_service.py`):** Evaluates 7 rolling-window anomaly patterns (`MULTIPLE_FAILED_LOGINS`, `IP_AUTH_BRUTE_FORCE`, `REPEATED_UNAUTHORIZED_ACCESS`, `INVALID_SHARE_TOKEN_PROBING`, `UNUSUAL_DOWNLOAD_FREQUENCY`, `REPEATED_PERMISSION_CHANGES`, `SUSPICIOUS_ACCOUNT_ACCESS`), deduplicating within `SUSPICIOUS_WINDOW_SECONDS` (`300s`) and classifying severities (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`) in `security_events`.
- **In-App Notification Center (`notification_service.py`):** Delivers recipient-isolated notifications on share invites, permission updates, revocations, upload completions, account status changes, and admin security alerts, surfaced via the top Navbar Bell Dropdown and dedicated `Notifications` view.
- **Reports & Storage Analytics (`report_service.py`, `analytics_service.py`):** Provides admin-only file/security reports with CSV exports and storage dashboards combining PostgreSQL quota/category/trend analytics with live `boto3` `list_objects_v2` AWS S3 bucket measurements.
