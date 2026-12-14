<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="TrustShare – Secure File-Sharing System Banner" width="100%" />

<br />
<br />

# TrustShare – Secure File-Sharing System

### PROJECT STATUS: MILESTONES 1–3 COMPLETED

![Project Status: Milestones 1–3 Completed](https://img.shields.io/badge/PROJECT_STATUS-MILESTONES_1%E2%80%933_COMPLETED-166534?style=for-the-badge)

</div>

- **Milestone 1 – Completed** — Project foundation, authentication, RBAC, and core file/folder vault.
- **Milestone 2 – Completed** — AES-256-GCM encryption, SHA-256 verification, PostgreSQL 17, AWS S3 cloud storage, and revocable sharing.
- **Milestone 3 – Completed** — Activity monitoring, immutable audit logs, in-app notifications, CSV reports, storage analytics, and suspicious activity detection *(locally verified; Milestone 4 deployment remains Planned, and MongoDB, Redis, and external email delivery are currently offline/unconfigured locally)*.

<div align="center">

**A locally verified secure file-sharing platform featuring AES-256-GCM encryption, SHA-256 integrity verification, JWT authentication and role-based access, secure AWS S3 storage, activity monitoring and audit logging, and in-app notifications with suspicious activity security monitoring.**

[![Milestone 1: Completed](https://img.shields.io/badge/Milestone_1-Completed-166534?style=flat-square)](./docs/MILESTONE1_STATUS.md)
[![Milestone 2: Completed](https://img.shields.io/badge/Milestone_2-Completed-15803D?style=flat-square)](./docs/MILESTONE2_REPORT.md)
[![Milestone 3: Completed](https://img.shields.io/badge/Milestone_3-Completed-15803D?style=flat-square)](./docs/MILESTONE3_REPORT.md)
[![Branch](https://img.shields.io/badge/Branch-Cibi--K-166534?style=flat-square)](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
[![React](https://img.shields.io/badge/React-18.3-15803D?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-15803D?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Encryption](https://img.shields.io/badge/Encryption-AES--256--GCM-166534?style=flat-square)](./docs/MILESTONE2_REPORT.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-DCFCE7?style=flat-square&labelColor=166534)](./LICENSE)

[Objectives](#project-objectives) · [Timeline](#milestone-progress-timeline) · [Milestone 2](#milestone-2-implementation--status) · [Architecture](#system-architecture) · [Security](#security-implementation) · [Screenshots](#application-screenshots) · [Setup & Run](#how-to-run-the-project) · [Testing](#testing-instructions)

</div>

---

<a id="project-objectives"></a>
## 1. Project Description & Objectives

**TrustShare** is a secure digital file-sharing and collaboration platform built under the **Infosys Springboard Internship Program** on branch `Cibi-K`. It enables authenticated users to encrypt, store, organize, share, and audit sensitive files inside a distraction-free green-and-white workspace (`#166534`, `#15803D`, `#DCFCE7`).

- **Primary Objectives:**
  - Enforce strict authentication and Role-Based Access Control (`Admin`, `User`, `Guest`).
  - Protect stored assets using server-side **AES-256-GCM** encryption and **SHA-256** integrity verification.
  - Enable controlled external and user-targeted file sharing with expiration and revocation.
  - Provide real-time administrative oversight over registered accounts, storage quotas, and audit logs.

---

## 2. Problem Statement & Solution Overview

- **Problem Statement:** Ad-hoc file transfers expose teams to plaintext storage leaks, untracked downloads, expired or non-revocable public links, and weak permission boundaries between standard users, guests, and administrators.
- **Solution Overview:** TrustShare decouples a **React 18 + Tailwind CSS** client from a hardened **FastAPI** backend. Inbound files are format-checked, hashed (`SHA-256`), encrypted with per-file derived **AES-256-GCM** subkeys inside a `TSENC1` envelope before touching disk, and served cleanly with role validation, token revocation, and audit logging.

---

<a id="milestone-progress-timeline"></a>
## 3. Milestone Progress Timeline

<div align="center">
  <a href="./docs/MILESTONE2_REPORT.md">
    <img src="./docs/assets/milestone-timeline.svg" alt="TrustShare Single-Line Milestone Timeline" width="960" />
  </a>
</div>

<details>
<summary>Mobile-friendly milestone status summary (text fallback)</summary>

| Stage | Scope | Status | Reference |
| :--- | :--- | :--- | :--- |
| **Milestone 1 – Project Foundation** | Project setup & requirements analysis, architecture & schema, UI wireframes, authentication & initial file management | **COMPLETED** | [`docs/MILESTONE1_STATUS.md`](./docs/MILESTONE1_STATUS.md) |
| **Milestone 2 – Secure Storage and File Sharing** | PostgreSQL connectivity, AWS S3 cloud storage (`trustshare-cibi-k-2026-files`), AES-256-GCM encryption/decryption, upload/download, RBAC permissions, expiring & revocable share links | **COMPLETED** | [`docs/MILESTONE2_REPORT.md`](./docs/MILESTONE2_REPORT.md) |
| **Milestone 3 – Monitoring and Analytics** | All 6 tasks implemented & verified: (i) Activity Monitoring, (ii) Immutable Audit Logs, (iii) In-App Notifications & Security Alerts, (iv) File Activity & Security Reports + CSV Export, (v) Storage Analytics + Live AWS S3 Metrics, (vi) Suspicious Activity Detection | **COMPLETED** | [`docs/MILESTONE3_REPORT.md`](./docs/MILESTONE3_REPORT.md) |
| **Milestone 4 – Testing and Deployment** | Performance testing, Docker containerization, HTTPS/TLS reverse proxy & production deployment | **PLANNED** | [`docs/PROJECT_TIMELINE.md`](./docs/PROJECT_TIMELINE.md) |

</details>

- **Milestone 1 – Project Foundation (Completed):** Project setup & requirements analysis, system architecture & schema design, UI wireframes & Vite/React/FastAPI scaffolding, authentication & initial file management.
- **Milestone 2 – Secure Storage and File Sharing (Completed):** Live PostgreSQL 17 integration, AWS S3 private bucket cloud storage (`boto3` + `trustshare-dev`), `AES-256-GCM` encryption & decryption (`TSENC1`), secure upload/download, SHA-256 verification, role-based permissions, and expiring/revocable sharing links.
- **Milestone 3 – Monitoring and Analytics (Completed — Tasks I–VI):**
  - **(i) Activity Monitoring System:** Real-time PostgreSQL tracking, `Activity Monitor` UI, filters, pagination & IDOR protection.
  - **(ii) Audit Logging Workflows:** Canonical immutable security events, sensitive data redaction & Admin-only `Audit Logs` UI.
  - **(iii) Notification & Security Alert System:** Persistent PostgreSQL notifications, top Navbar Bell Dropdown & `Notifications` page with recipient isolation.
  - **(iv) File Activity & Security Reports:** Admin `Reports` dashboard with summary metrics, date/user/event filters & CSV downloads.
  - **(v) Storage Analytics & Usage Dashboard:** Quota, category, user & trend visualizations distinguishing PostgreSQL metadata from live AWS S3 bucket metrics.
  - **(vi) Suspicious Activity Detection:** Configurable rolling-window anomaly detection (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), deduplication & `Security Monitoring` admin console.
- **Milestone 4 – Testing and Deployment (Planned):** Performance load testing, Docker production deployment, and final project presentation.

---

## 4. Milestone Status Breakdown

### Completed Milestone 1
- Email/password registration, login (`bcrypt` + HS256 JWT), and profile/logout controls.
- Role-Based Access Control (`Admin`, `User`, `Guest` read-only tier).
- Workspace dashboard with storage quota bar, category filter chips, recent files, and activity feed.
- File upload/download, folder creation/deletion, duplicate filename resolution, Starred files, and Trash bin.
- Basic expiring share link generation and SHA-256 checksum computation.

<a id="milestone-2-implementation--status"></a>
### Milestone 2 Implementation & Status *(Verified Scope)*
- **AES-256-GCM Encryption at Rest:** Per-file HKDF-SHA256 derived subkeys + `TSENC1` binary envelope (`salt + nonce + AES-GCM ciphertext + tag`) via [`backend/app/core/encryption.py`](./backend/app/core/encryption.py).
- **Live Integrity & Decryption Verification:** Encrypted downloads verify GCM tag + plaintext `SHA-256` automatically; on-demand `POST /api/v1/files/{id}/verify` exposed in the File Details drawer.
- **JWT Logout Revocation & Rate Limiting:** Tokens carry `jti` claims checked against `revoked_tokens` (and Redis when active); `POST /auth/login` enforces brute-force `429` throttling.
- **Security Middleware:** Adds `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **Enhanced Sharing & File Lifecycle:** User-targeted email sharing, **Shared with Me** inbox view, public **Shared Link Landing Page** (`/?share=<token>`), link **Revoke** (`DELETE /files/shares/{id}`), inline file **Rename**, **Move Folder**, and **Restore from Trash**.
- **Admin Governance Panel:** Admin-only tab to inspect active encryption/database status, activate/deactivate user accounts (`PATCH /auth/users/{id}/status`), and filter audit logs (`GET /auth/audit-logs`).
- **Safe Database Schema Migration:** Automatic non-destructive `ALTER TABLE` upgrades (`ensure_milestone2_schema`) preserving Milestone 1 records.

---

## 5. Main Features

| Feature | Summary |
| :--- | :--- |
| **AES-256-GCM Storage Encryption** | Files encrypted at rest on disk using unique random salt and nonce per upload. |
| **On-Demand Integrity Verification** | Re-verifies AES-GCM authentication tag and SHA-256 hash directly from File Details. |
| **Role-Based Access Control** | Distinct `Admin`, `User`, and read-only `Guest` workflows enforced in UI and API. |
| **Direct & Public Expiring Sharing** | Share with specific user emails (`Shared with Me`) or copy public `/?share=` links with instant revocation. |
| **Complete File Lifecycle & Safe Preview** | Upload, decrypt & download, inline safe preview (`/files/{id}/preview`), rename, move folders, star, soft-delete with split-confirm, restore, and purge. |
| **Account Settings & Posture** | Profile updates, password rotation with audit logging, and live database/S3/notification delivery posture (`Settings`). |
| **JWT Revocation & Rate Limiting** | Logout invalidates bearer tokens immediately via `jti`; login endpoint resists brute-force attacks. |
| **Admin Governance Dashboard** | Monitor database/crypto health, toggle user status, and filter live security audit logs. |
| **Activity Monitor & Audit Logs** | User activity history, system-wide admin visibility, immutable audit logs & CSV reporting. |
| **Notifications & Anomaly Alerts** | Navbar Bell dropdown, recipient-isolated notifications, expiring-share reminders & rolling-window suspicious activity detection. |
| **Storage Analytics Dashboard** | Capacity/quota charts, largest files, trends & live AWS S3 bucket object inspection. |
| **Editorial Liquid Glass UI** | Classic Editorial × Green Liquid Glass Morphism (`#166534`, `#15803D`, `#0B2418`, `#F7F8FA`, `Newsreader` + `Plus Jakarta Sans`) responsive across desktop & mobile (`375×812`) with `prefers-reduced-motion` support. |

---

## 6. Technology Stack

| Layer | Actively Running Locally | Configured / Planned |
| :--- | :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `5.4`, Tailwind CSS `3.4`, Axios `1.7.7`, Lucide Icons | — |
| **Backend** | Python `3.12`, FastAPI `0.115.0`, Pydantic `2.9.2`, SQLAlchemy `2.0.35`, Uvicorn `0.30.6` | Production ASGI + HTTPS reverse proxy |
| **Security & Crypto** | `cryptography 50.0.0` (`AES-256-GCM`, `HKDF-SHA256`), `passlib` + `bcrypt 4.0.1`, `python-jose` JWT (`jti` revocation) | KMS / Vault external key rotation |
| **Database** | **PostgreSQL 17 (`trustshare_db`)** connected live on `127.0.0.1:5432` (non-destructive migration from SQLite fallback via `migrate_sqlite_to_postgres.py`) | MongoDB (`pymongo` CRUD/indexes) & Redis (`redis` JSON cache/TTL/rate-limit) implemented; local daemons offline until started via Windows/Docker |
| **Storage** | **`S3StorageProvider` (`boto3`)** connected live to private bucket `trustshare-cibi-k-2026-files` (`ap-south-1`, `AWS_PROFILE=trustshare-dev`) + **`LocalStorageProvider`** fallback | Hybrid per-file `storage_provider` routing preserves legacy local files alongside S3 objects |

---

<a id="system-architecture"></a>
## 7. System Architecture & Database Architecture

### System Architecture
```mermaid
flowchart LR
    FE["React 18 + Tailwind Frontend\n(Shared Landing, Dashboard, Files, Admin Panel)"] -->|"REST API + JWT Bearer"| SEC["FastAPI Gateway & Middleware\n(Security Headers, Rate Limit, RBAC, JTI Check)"]

    SEC --> CRYPTO["Crypto & Integrity Engine\n(AES-256-GCM + HKDF + SHA-256)"]
    SEC --> ORM["SQLAlchemy ORM\n(PostgreSQL 17 Live / SQLite Fallback)"]
    SEC -.->|"30s Cooldown Fallback"| AUX["MongoDB CRUD & Redis Cache Clients\n(Telemetry & Session/Analytics Cache)"]

    CRYPTO --> DISK[("Hybrid Storage Vault\n(Local TSENC1 + AWS S3 boto3)")]
    ORM --> DB[("PostgreSQL 17 (Live Primary)\n+ SQLite Safe Fallback")]

    classDef primary fill:#15803D,stroke:#166534,color:#FFFFFF,stroke-width:1.5px;
    classDef soft fill:#DCFCE7,stroke:#15803D,color:#166534,stroke-width:1.5px;
    classDef neutral fill:#F8FAFC,stroke:#CBD5E1,color:#334155,stroke-width:1.5px;

    class FE,SEC primary;
    class CRYPTO,ORM,DISK,DB soft;
    class AUX neutral;
```

### Database Schema Summary
- **Relational Tables (`users`, `folders`, `files`, `file_permissions`, `audit_logs`, `revoked_tokens`):** Enforce referential integrity, encrypted asset metadata (`is_encrypted`, `encryption_algorithm`), revocation state (`is_revoked`, `revoked_tokens.jti`), user-targeted sharing (`shared_with_email`), and relational audit logs.
- **NoSQL & Cache Integrations:** `MongoClient` (`user_activity_logs`, `file_activity_logs`, `security_audit_events`) and `Redis` (`user_session:{id}`, `revoked_token:{jti}`, `login_fail:{key}`, `file_downloads:{id}`) connect automatically when running and degrade safely to SQLite / thread-safe memory fallbacks when offline.

---

<a id="security-implementation"></a>
## 8. Security, Encryption & Sharing Workflows

- **AWS S3 Cloud Storage & Encryption Workflow:** Inbound files pass extension allowlist validation, stream through `SHA-256`, get encrypted in-app with per-file HKDF-`SHA256` keys + `AES-256-GCM` (`TSENC1` header + 16B salt + 12B nonce + tag), and upload to private S3 (`trustshare-cibi-k-2026-files/trustshare-vault/...`) with `ServerSideEncryption="AES256"` and zero public access. Downloads reverse the flow (`get_object` -> GCM tag auth -> SHA-256 verification -> plaintext stream), and regional SigV4 presigned URLs are generated on demand for S3-backed files.
- **Authentication & Authorization:** `bcrypt` password hashes, `HS256` JWTs with `jti` revocation stored in `revoked_tokens` (and Redis), login brute-force `429` throttling, and route-level RBAC guards (`Admin`, `User`, read-only `Guest`).
- **Secure Sharing Workflow:** Owners create expiring share links (`viewer` / `editor`) optionally scoped to `shared_with_email`. Public recipients inspect/decrypt via `/?share=<token>`, while expired or revoked links immediately return `410 Gone`.
- **Safe Key Management:** Master key is loaded via `FILE_ENCRYPTION_KEY` (or generated once into gitignored `backend/.trustshare_local.key`), and AWS credentials load cleanly from local CLI profile `AWS_PROFILE=trustshare-dev` (or env vars in deployment). Zero credentials or keys exist in Git.

---

<a id="application-screenshots"></a>
## 9. Application Screenshots

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/file-details-integrity.png" alt="Encrypted File Details and Integrity Verification" />
      <br />
      <sub><strong>1. AES-256-GCM Details &amp; Live Integrity Verification</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/share-revoke.png" alt="Enhanced Share Modal with User Email and Revoke" />
      <br />
      <sub><strong>2. User Email Sharing, Link Copy &amp; Instant Revocation</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/shared-landing.png" alt="Public Shared File Decrypt and Download Landing" />
      <br />
      <sub><strong>3. Public Shared File Landing (<code>/?share=&lt;token&gt;</code>)</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/shared-with-me.png" alt="Shared with Me Collaborator Inbox" />
      <br />
      <sub><strong>4. Shared with Me View</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/admin-panel.png" alt="Admin Governance and Security Panel" />
      <br />
      <sub><strong>5. Admin Governance, DB Health &amp; Audit Trail</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/dashboard.png" alt="Workspace Dashboard" />
      <br />
      <sub><strong>6. Main Workspace Dashboard</strong></sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/login.png" alt="Login Screen" />
      <br />
      <sub><strong>7. Login Screen</strong></sub>
    </td>
    <td width="50%" align="center" valign="middle">
      <img src="./docs/assets/screenshots/mobile-view.png" alt="Mobile Responsive Dashboard" width="215" />
      <br />
      <sub><strong>8. Mobile Responsive Layout (<code>390×844</code>)</strong></sub>
    </td>
  </tr>
</table>

<details>
<summary>Additional UI &amp; Word Deliverables (<code>docs/</code>)</summary>

- [`LOCAL_MILESTONE3_DEMO_GUIDE.md`](./LOCAL_MILESTONE3_DEMO_GUIDE.md) — Localhost Milestone 3 mentor demonstration walkthrough, verification results & cleanup guide
- [`docs/MILESTONE3_INITIAL_AUDIT.md`](./docs/MILESTONE3_INITIAL_AUDIT.md) — Phase 1 baseline audit, security gaps & deployment blockers
- [`docs/MILESTONE3_IMPLEMENTATION_REPORT.md`](./docs/MILESTONE3_IMPLEMENTATION_REPORT.md) — Milestone 3 implementation details across all 6 tasks + UI transformation
- [`docs/MILESTONE3_TEST_REPORT.md`](./docs/MILESTONE3_TEST_REPORT.md) — Verified automated backend test counts, Vite production build & live browser UI QA
- [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md) — Vercel SPA frontend (`frontend/vercel.json`) & FastAPI backend (`render.yaml`) deployment guide
- [`docs/SECURITY_IMPLEMENTATION.md`](./docs/SECURITY_IMPLEMENTATION.md) — Cryptographic design, RBAC, IDOR guards & safe preview controls
- [`docs/UI_DESIGN_SYSTEM.md`](./docs/UI_DESIGN_SYSTEM.md) — Classic Editorial × Green Liquid Glass Morphism typography, tokens & accessibility spec
- [`docs/MILESTONE2_REPORT.md`](./docs/MILESTONE2_REPORT.md) — Milestone 2 implementation, AWS S3 verification & security report
- [`docs/MILESTONE3_REPORT.md`](./docs/MILESTONE3_REPORT.md) — Concise Milestone 3 Tasks I–VI summary report
- [`docs/PROJECT_TIMELINE.md`](./docs/PROJECT_TIMELINE.md) — Complete 4-milestone internship timeline & status tracker
- [`docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md`](./docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md) — AWS S3, IAM profile & multi-database setup guide
- [`docs/TESTING_REPORT.md`](./docs/TESTING_REPORT.md) — Live PostgreSQL, AWS S3, Milestone 3 & mock unit test results
- [`docs/SYSTEM_ARCHITECTURE.md`](./docs/SYSTEM_ARCHITECTURE.md) — Updated 3-tier + AWS S3 & Milestone 3 architecture blueprint
- [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) — Updated schema including `audit_logs`, `notifications` & `security_events`
- [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md) — Complete REST & Swagger endpoint reference (`/docs`)
- [`docs/word_documents/TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx`](./docs/word_documents/TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx)
- [`docs/word_documents/TrustShare_System_Architecture_and_Database_Schema.docx`](./docs/word_documents/TrustShare_System_Architecture_and_Database_Schema.docx)
- [`docs/word_documents/TrustShare_UI_Wireframes_and_Workflow_Planning.docx`](./docs/word_documents/TrustShare_UI_Wireframes_and_Workflow_Planning.docx)
- [`docs/word_documents/TrustShare_Milestone1_Screenshots_Every_View.docx`](./docs/word_documents/TrustShare_Milestone1_Screenshots_Every_View.docx)

</details>

---

<a id="how-to-run-the-project"></a>
## 10. Installation, Environment, Database Setup & Running Locally

### Prerequisites
- **Python** `3.10+` (verified on Python `3.12`)
- **Node.js** `18+` and **npm**
- **Git** *(Docker Desktop optional for external PostgreSQL, MongoDB, and Redis containers)*

### 1. Clone Branch `Cibi-K`
```bash
git clone -b Cibi-K https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System.git
cd TrustShare-Secure-File-Sharing-System
```

### 2. Environment Variables (`backend/.env`)
Copy [`backend/.env.example`](./backend/.env.example) to `backend/.env` and customize secrets cleanly:
```bash
cp backend/.env.example backend/.env
```
Key variables (never commit real secrets to Git):
- `SECRET_KEY` — Strong random JWT signing secret
- `FILE_ENCRYPTION_KEY` — 32-byte URL-safe base64 AES-256 key (auto-generated into gitignored `.trustshare_local.key` in local dev if omitted)
- `ENCRYPTION_ENABLED=true`
- `DATABASE_URL=postgresql+psycopg2://postgres@127.0.0.1:5432/trustshare_db` *(or `sqlite:///./trustshare.db` fallback)*
- `STORAGE_TYPE=s3` *(or `local` fallback)*
- `AWS_PROFILE=trustshare-dev` *(local AWS CLI profile; or `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` in container prod)*
- `AWS_REGION=ap-south-1`
- `AWS_S3_BUCKET_NAME=<your-private-bucket>`
- `AWS_S3_PREFIX=trustshare-vault`
- `MONGODB_URL` / `REDIS_URL` *(used automatically when local or containerized daemons are running)*

#### AWS CLI Profile Setup (`trustshare-dev`)
```bash
aws configure --profile trustshare-dev
# Enter IAM Access Key ID, Secret Access Key, default region: ap-south-1
```

> Full PostgreSQL migration, MongoDB/Redis Windows enablement, and AWS S3 IAM/bucket setup instructions are documented in [`docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md`](./docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md).

### 3. Database Setup
- **PostgreSQL 17 Primary (`trustshare_db`) & Safe Migration:** Run `python backend/migrate_sqlite_to_postgres.py` to copy existing SQLite data idempotently into PostgreSQL without removing `backend/trustshare.db`.
- **Zero-Config SQLite Fallback:** If `DATABASE_URL` points to SQLite, SQLAlchemy creates tables, applies `ensure_milestone2_schema()`, and seeds demo accounts automatically.
- **MongoDB & Redis Containers (requires WSL2 + Docker Desktop running):**
  ```bash
  docker compose up -d mongodb redis
  ```

### 4. Backend Setup & Startup
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 5. Frontend Setup & Startup
```bash
cd frontend
npm install
npm run dev
```

### Application & API URLs
| Resource | URL |
| :--- | :--- |
| **TrustShare Web App** | `http://localhost:5173` |
| **Backend API Root** | `http://127.0.0.1:8000` |
| **Swagger / OpenAPI Docs** | `http://127.0.0.1:8000/docs` |

> Pre-seeded demo credentials (`User`, `Admin`, `Guest`) can be filled cleanly using the quick-demo buttons on the Login screen without storing passwords in documentation.

### 6. Production Deployment (Vercel Frontend + FastAPI Container Backend)
- **Frontend (`Vercel`):** Pre-configured via [`frontend/vercel.json`](./frontend/vercel.json) (Vite build -> `dist/`, SPA rewrite `/(.*) -> /index.html`, HTTP security headers) and [`frontend/.env.example`](./frontend/.env.example) (`VITE_API_URL`).
- **Backend (`Render / Docker`):** Pre-configured via [`render.yaml`](./render.yaml) and [`backend/Dockerfile`](./backend/Dockerfile) with `FRONTEND_URL` / `CORS_ORIGIN_REGEX` CORS support for Vercel origins.
- See [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md) for step-by-step live deployment instructions (`vercel login` / GitHub import + PostgreSQL/S3 environment variables).

---

<a id="testing-instructions"></a>
## 11. Testing Instructions

```bash
# 1. With backend running on port 8000 — Milestone 2 HTTP, AES-256, RBAC & Security Suite (12/12)
cd backend
python -u test_milestone2.py

# 2. Milestone 1 & Storage Crypto Regression Suite (16/16)
cd backend
python -u test_e2e.py

# 3. Phase 1 (PostgreSQL/MongoDB/Redis) & Phase 2 (AWS S3) Verification Suite
cd backend
python -u test_phase1_phase2.py

# 4. Milestone 3 Task 1 & Task 2 Live PostgreSQL & S3 Verification Suite
cd backend
python -u test_milestone3_task1_task2.py

# 5. Milestone 3 Tasks III–VI (Notifications, Reports, Analytics, Detection) Live Suite
cd backend
python -u test_milestone3_tasks3_to_6.py

# 6. Frontend Production Build Check
cd frontend
npm run build
```

---

## 12. Known Limitations & Future Enhancements

- **Current Service Connectivity State:** **PostgreSQL 17** (`trustshare_db` on `127.0.0.1:5432`) and **AWS S3 (`trustshare-cibi-k-2026-files`, `ap-south-1` via profile `trustshare-dev`)** are connected live and verified end-to-end. **MongoDB (`27017`)** and **Redis (`6379`)** client operations are implemented cleanly, while local daemons are offline locally until enabled via WSL2 + Docker Desktop or native Windows installers; `/api/v1/health/databases` and the Admin Panel report their live state truthfully with SQL/memory fallback.
- **Notification Channels:** In-app persistent notifications are fully functional via PostgreSQL; external Email/SMS notification delivery is intentionally left unconfigured until production SMTP/SNS integration in Milestone 4.
- **Future Enhancements (Milestone 4):**
  - Enabling local/containerized MongoDB & Redis daemons for live telemetry streaming and analytics caching.
  - Performance/load benchmarking, Docker production deployment, and HTTPS/TLS reverse proxy hardening.

---

## Contributors & Project Attribution

- **Developer:** Cibi K (`Cibi-K` branch)
- **Program:** Infosys Springboard Internship Program
- **Repository:** [TrustShare-Secure-File-Sharing-System](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
- **License:** [MIT License](./LICENSE)
