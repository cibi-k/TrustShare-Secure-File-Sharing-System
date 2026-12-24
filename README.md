<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="TrustShare – Secure File-Sharing System Banner" width="100%" />

<br />
<br />

# TrustShare – Secure File-Sharing System

### PROJECT STATUS: MILESTONES 1–3 & STAGE 4 COMPLETED (READY FOR PRODUCTION DEPLOYMENT)

![Status: Stages 1-4 Complete](https://img.shields.io/badge/PROJECT_STATUS-STAGES_1%E2%80%934_COMPLETE-166534?style=for-the-badge)

</div>

- **Milestone 1 – Foundation and architecture (Completed)**
- **Milestone 2 – Authentication and core file management (Completed)**
- **Milestone 3 – Advanced security and integrations (Completed)**
- **Stage 4 – Transactional email integration (Completed — Resend API verified locally within sandbox scope)**
- **Stage 5 – Four-Role Collaboration Architecture & Deployment Readiness (Implemented locally — awaiting cloud deployment approval)**

<div align="center">

**An enterprise-ready encrypted file-sharing platform featuring a Four-Role Access Architecture (Individual User, Organization, External User, Admin), React 18 + Vite, FastAPI, PostgreSQL + Alembic, AES-256-GCM encryption on AWS S3, SHA-256 integrity checks, HttpOnly refresh-cookie JWT + Google OAuth 2.0, Resend transactional email workflows, immutable audit logs, and real-time suspicious activity monitoring.**

[![Branch](https://img.shields.io/badge/Branch-Cibi--K-166534?style=flat-square)](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
[![React](https://img.shields.io/badge/React-18.3-15803D?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-15803D?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_%2B_Alembic-166534?style=flat-square&logo=postgresql&logoColor=white)](./docs/DATABASE_SCHEMA.md)
[![AWS S3](https://img.shields.io/badge/AWS_S3-AES--256--GCM-15803D?style=flat-square&logo=amazonaws&logoColor=white)](./docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md)
[![Resend](https://img.shields.io/badge/Email-Resend-166534?style=flat-square)](./docs/EMAIL_INTEGRATION.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-DCFCE7?style=flat-square&labelColor=166534)](./LICENSE)

[Overview](#project-overview) · [Four-Role System](#four-role-system) · [Timeline](#milestone-progress-timeline) · [Architecture](#system-architecture) · [Features](#main-features) · [Security](#security-implementation) · [Setup & Demo](#how-to-run-the-project) · [Deployment](#production-deployment) · [Testing](#testing-instructions)

</div>

---

<a id="project-overview"></a>
## 1. Project Overview

**TrustShare – Secure File-Sharing System** is a full-stack secure collaboration platform built under the **Infosys Springboard Internship Program** on branch `Cibi-K`. It supports four distinct account categories inside a cohesive green-and-white (`#166534`, `#15803D`, `#DCFCE7`) enterprise interface.

- **Problem Solved:** Traditional ad-hoc file sharing mixes personal files, team workspaces, and external contractors in one privilege model, exposes unencrypted files, and provides weak accountability over lingering shares or unauthorized probing.
- **Solution Architecture:** TrustShare separates **Individual Users**, **Organizations** (dedicated company workspaces with `owner`/`manager`/`member`/`viewer` controls), **External Users** (invitation-scoped collaborator access), and **Administrators** (platform governance without public registration). Every file undergoes extension/size/atomic quota checks, `SHA-256` hashing, and per-file HKDF `AES-256-GCM` (`TSENC1`) encryption.

---

<a id="four-role-system"></a>
## 2. Four-Role Access Architecture & Account Flows

| Account Category | Login Portal | Registration / Onboarding | Primary Dashboard & Capabilities | Security Boundary |
| :--- | :--- | :--- | :--- | :--- |
| **1. Individual User** (`account_type: individual`, `role: User`) | `/login/individual` (card #1 on `/`) | Public registration (`/register`) + optional Google Sign-In | Personal Vault overview, upload/download/preview, folders, search, Favorites/Starred, Trash, Shared By Me, Shared With Me, Activity, Notifications | Cannot view another user's private files, org internal vaults, or Admin routes |
| **2. Organization** (`account_type: organization`, `role: Organization` or active `OrganizationMember`) | `/login/organization` (card #2 on `/`) | Dedicated Organization signup (`/register/organization`: Org Name, Business Email, Owner) or teammate org invite (`/?org_invite=<token>`) | Shared company files & folders (`organization_id`), Member invites & access levels (`owner`/`manager`/`member`/`viewer`), Internal & External sharing, Org storage quota, Scoped Org Activity | Org Owner/Manager governs org workspace only — blocked (`403`) from platform-wide Admin routes |
| **3. External User** (`account_type: external`, `role: External` / legacy `Guest`) | `/login/external` (card #3 on `/`) | Emailed file-share invitation setup (`/?share=<token>` → Complete External Setup) | Invitation-scoped Shared With Me dashboard (`Pending`, `Active`, `Expired/Revoked`), decrypted view/download, expiry visibility, access notifications | Strictly isolated from org internal workspaces and personal uploads/folders (`403`) |
| **4. Admin** (`account_type: admin`, `role: Admin`) | Dedicated **Admin Login** link (`/login/admin`) | Internally provisioned only (**public registration returns `403`**) | Platform Governance console: Users across all roles, Organization activate/suspend/quota, Files & Share Oversight + Force Revoke, Resend Email Logs, Audit Logs, Reports, Analytics, Security Center | Cannot be accessed via Individual/Org/External login portals (`403` portal guard) |

### Portal & Non-Destructive Database Migration
- **Portal Isolation (`login_portal`):** Selecting an account portal NEVER grants privileges; backend `validate_login_portal()` validates credentials against actual DB roles & active organization memberships and rejects mismatched portals (`403` + `UNAUTHORIZED_ACCESS` audit event).
- **Non-Destructive Account Mapping (Alembic `e8a4b2c9d103`):**
  - Existing `User` accounts -> `account_type = 'individual'` (`role` preserved as `User`)
  - Existing `Guest` accounts -> `account_type = 'external'` (`role` preserved as `Guest`, sharing external collaborator protections cleanly)
  - Existing `Admin` accounts -> `account_type = 'admin'` (`role` preserved as `Admin`)
  - New **Organization** owners -> `role = 'Organization'`, `account_type = 'organization'` + `organizations` + `organization_members` records.

### Organization & External Collaboration Workflows
1. **Individual / Organization Share -> External Onboarding:** Uploader shares a file targeting `partner@external.com` (setting `share_scope="external"`, permission `viewer`/`editor`, and expiration hours). TrustShare dispatches a Resend invitation link (`/?share=<token>`). Recipient opens the link, sets their name + password via `POST /api/v1/auth/register-external-invite`, receives an `External` account bound cleanly to `FilePermission`, and lands in **Shared With Me**. Revoking or letting an invite expire blocks downloads (`410 Gone` / `404`) and displays an explicit **Revoked** or **Expired** badge.
2. **Organization Workspace & Team Collaboration:** Organization registration provisions a separate `Organization` entity (default 5 GB shared quota). Owners and Managers invite teammates (`POST /api/v1/organizations/members/invite`) as `manager`, `member`, or `viewer` (read-only within org), collaborate inside scoped folders/files, send internal team shares (`share_scope="internal"`) or external partner invitations (`share_scope="external"`), and monitor `GET /api/v1/organizations/activities`.

---

<a id="milestone-progress-timeline"></a>
## 2. Project Development Timeline

<div align="center">
  <img src="./docs/assets/milestone-timeline.svg" alt="TrustShare Milestone Timeline" width="960" />
</div>

| Stage | Scope | Status | Reference |
| :--- | :--- | :--- | :--- |
| **Milestone 1 – Foundation and architecture** | Architecture, PostgreSQL/SQLite schema, UI scaffolding, registration, login, RBAC, core file & folder operations | **COMPLETED** | [`docs/MILESTONE1_STATUS.md`](./docs/MILESTONE1_STATUS.md) |
| **Milestone 2 – Authentication and core file management** | AWS S3 integration, AES-256-GCM encryption/decryption, SHA-256 verification, expiring & revocable share links, hardening | **COMPLETED** | [`docs/MILESTONE2_REPORT.md`](./docs/MILESTONE2_REPORT.md) |
| **Milestone 3 – Advanced security and integrations** | Activity monitoring, immutable audit logs, in-app notifications, CSV reports, storage analytics, anomaly detection, Google OAuth 2.0, HttpOnly cookies & Alembic | **COMPLETED** | [`docs/MILESTONE3_REPORT.md`](./docs/MILESTONE3_REPORT.md) |
| **Stage 4 – Transactional email integration** | Resend email provider, hashed single-use email verification & password reset tokens, share invites, permission updates, security alerts (`CRITICAL` bypass), preferences | **COMPLETED** | [`docs/EMAIL_INTEGRATION.md`](./docs/EMAIL_INTEGRATION.md) |
| **Final Stage – Production deployment and verification** | Trusted proxy-header hardening, Render & Vercel blueprints (`render.yaml`, `Dockerfile`, `vercel.json`), documentation & cloud push | **READY / AWAITING CLOUD AUTH** | [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md) |

---

## 3. Technology Stack

| Layer | Actively Integrated | Deployment / Optional Infrastructure |
| :--- | :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `5.4`, Tailwind CSS `3.4`, Axios `1.7.7`, Lucide Icons, Google Identity Services SDK | Vercel SPA hosting (`frontend/vercel.json`) |
| **Backend** | Python `3.12`, FastAPI `0.115.0`, SQLAlchemy `2.0.35`, Alembic `1.13.2`, Pydantic `2.9.2`, Uvicorn `0.30.6` | Docker + Render Web Service (`render.yaml`) |
| **Database** | **PostgreSQL 17** (`trustshare_db`) managed with Alembic (`d7f3c9e1a204` head) + SQLite local test/fallback support | Optional **MongoDB** & **Redis** clients configured (degrade safely when offline locally; Redis recommended for multi-worker prod rate limiting) |
| **Storage & Security** | **AWS S3** (`boto3`, `trustshare-cibi-k-2026-files`, `ap-south-1`), `AES-256-GCM` (`TSENC1`), `SHA-256`, `bcrypt`, HttpOnly cookie refresh rotation | Local encrypted vault fallback (`LocalStorageProvider`) preserved for legacy files |
| **Identity & Email** | **Google OAuth 2.0** (`google-auth` ID token + state/nonce validation), **Resend** (`resend==2.58.0`) | Verified Resend custom domain DNS required before unrestricted external email delivery |

---

<a id="system-architecture"></a>
## 4. System Architecture

```mermaid
flowchart LR
    P["Account Portal Selection (/)\nIndividual · Organization · External · Admin"] --> FE["React 18 + Vite SPA\n(Vercel)"]
    FE -->|"HTTPS + Bearer JWT\n+ HttpOnly Refresh Cookie"| API["FastAPI Backend\n(Render / Uvicorn Trusted Proxy)"]

    API --> AUTH["4-Role Portal Auth, RBAC,\nGoogle OAuth & Hashed Email Tokens"]
    API --> ORGS["Organization Workspaces\n(Members, Access Levels, Org Quotas)"]
    API --> CRYPTO["AES-256-GCM + HKDF\n+ SHA-256 Integrity Engine"]
    API --> PG[("PostgreSQL + Alembic (e8a4b2c9d103)\n(Users, Orgs, Files, Shares, Audits, Tokens)")]
    CRYPTO --> S3[("Private AWS S3 Bucket\n(Encrypted TSENC1 Objects)")]
    AUTH --> RESEND["Resend Email API\n(Verify, Reset, Share & Org Invites, Alerts)"]
    ORGS --> PG

    classDef primary fill:#15803D,stroke:#166534,color:#FFFFFF,stroke-width:1.5px;
    classDef soft fill:#DCFCE7,stroke:#15803D,color:#166534,stroke-width:1.5px;

    class FE,API primary;
    class P,AUTH,ORGS,CRYPTO,PG,S3,RESEND soft;
```

---

<a id="main-features"></a>
## 5. Key Features

- **Authentication & Sessions:** Registration, login, logout, short-lived memory-only access JWTs, atomic `HttpOnly` refresh-token rotation with reuse detection, password rotation, and `bcrypt` hashing.
- **Google OAuth 2.0:** Cryptographic Google ID-token verification (`iss`, `aud`, `exp`, `sub`, `email_verified`, single-use `state`+`nonce`), explicit Settings linking/unlinking, and anti-takeover `409` protection.
- **Transactional Email (Resend):** Branded responsive HTML + plain-text emails for account verification, resend verification, anti-enumeration forgot/reset password (revoking active sessions), file-share invitations, permission changes/revocations, and security alerts (`CRITICAL` alerts bypass opt-out), backed by `EmailDeliveryLog` (`SENT`, `FAILED`, `SKIPPED_DISABLED`, `SKIPPED_NOT_CONFIGURED`).
- **Encrypted Vault & File Lifecycle:** Multi-file upload, atomic storage-quota reservation, AES-256-GCM encryption, `SHA-256` integrity checks, decrypted downloads, safe inline preview (`nosniff`), folder creation/rename/nesting, search/filter, Starred, and Trash/Restore/Purge.
- **Controlled Sharing & RBAC:** Direct collaborator sharing (`Shared with Me` / `Shared by Me`), expiring `/?share=<token>` links, permission updates (`viewer`/`editor`), instant revocation (`410 Gone`), and `Admin` / `User` / read-only `Guest` enforcement.
- **Security & Governance:** Activity monitoring, immutable admin audit logs, notification center + preferences, file/security CSV reports, storage analytics + live AWS S3 inspection, rolling-window anomaly detection, admin user governance, and trusted proxy IP resolution.

---

<a id="security-implementation"></a>
## 6. Security Highlights

- **Encryption & Storage:** Server-side `AES-256-GCM` (`TSENC1`) with per-file HKDF-SHA256 keys, private AWS S3 bucket (`ServerSideEncryption="AES256"`), regional SigV4 presigned URLs, extension allowlisting, and filename traversal sanitization.
- **Token & Session Hardening:** Access JWTs stay strictly in JS memory; refresh tokens use `HttpOnly` cookies protected by `Origin`/`Referer` + `Sec-Fetch-Site` + `X-TrustShare-CSRF` checks; email verification/reset tokens are `SHA-256` hashed (`email_tokens`) with strict expiration and single-use atomic consumption.
- **Production Fail-Safes & Proxy Security:** `validate_production_security()` refuses startup without strong `SECRET_KEY` and `FILE_ENCRYPTION_KEY`; `get_trusted_client_ip()` parses `X-Forwarded-For` right-to-left **only** when the direct peer matches `TRUSTED_PROXY_IPS`; Uvicorn runs with scoped `--forwarded-allow-ips`.
- **No Exposed Secrets:** All credentials are injected via environment variables cleanly excluded from Git and frontend bundles.

---

<a id="application-screenshots"></a>
## 7. Application Screenshots & Deliverables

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
<summary>Documentation &amp; Word Deliverables (<code>docs/</code>)</summary>

- [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md) — Complete Vercel, Render, PostgreSQL/Alembic, S3, OAuth & Resend deployment runbook
- [`docs/GOOGLE_OAUTH_SETUP.md`](./docs/GOOGLE_OAUTH_SETUP.md) — Google Cloud Console OAuth 2.0 setup, security flow & account linking
- [`docs/EMAIL_INTEGRATION.md`](./docs/EMAIL_INTEGRATION.md) — Resend configuration, hashed tokens, `onboarding@resend.dev` limits & custom domain DNS
- [`docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md`](./docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md) — AWS S3 IAM, PostgreSQL, MongoDB & Redis setup
- [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md) · [`docs/SYSTEM_ARCHITECTURE.md`](./docs/SYSTEM_ARCHITECTURE.md) · [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) · [`docs/SECURITY_IMPLEMENTATION.md`](./docs/SECURITY_IMPLEMENTATION.md)
- Word Reports (`docs/word_documents/`):
  - [`TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx`](./docs/word_documents/TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx)
  - [`TrustShare_System_Architecture_and_Database_Schema.docx`](./docs/word_documents/TrustShare_System_Architecture_and_Database_Schema.docx)
  - [`TrustShare_UI_Wireframes_and_Workflow_Planning.docx`](./docs/word_documents/TrustShare_UI_Wireframes_and_Workflow_Planning.docx)
  - [`TrustShare_Milestone1_Screenshots_Every_View.docx`](./docs/word_documents/TrustShare_Milestone1_Screenshots_Every_View.docx)

</details>

---

<a id="how-to-run-the-project"></a>
## 8. Installation, Configuration & Local Setup

### Prerequisites
- **Python** `3.12+`, **Node.js** `18+` & **npm**, **PostgreSQL 17** (or SQLite fallback), **AWS CLI / IAM credentials** (`STORAGE_TYPE=s3`), **Google OAuth Client ID**, and **Resend API Key**.

### 1. Clone Branch `Cibi-K`
```bash
git clone -b Cibi-K https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System.git
cd TrustShare-Secure-File-Sharing-System
```

### 2. Backend Setup, Database Migrations & Startup
```bash
cd backend
python -m pip install -r requirements.txt
cp .env.example .env   # Configure DATABASE_URL, SECRET_KEY, FILE_ENCRYPTION_KEY, AWS_*, GOOGLE_CLIENT_ID, RESEND_API_KEY
python -m alembic upgrade head
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup & Startup
```bash
cd frontend
npm install
cp .env.example .env   # Configure VITE_API_URL=http://127.0.0.1:8000/api/v1 and VITE_GOOGLE_CLIENT_ID
npm run dev
```

### Local URLs & API Documentation
- **Frontend Web App:** `http://localhost:5173`
- **Backend API Root & Health:** `http://127.0.0.1:8000` · `http://127.0.0.1:8000/api/v1/health/databases`
- **Interactive API Docs:** `http://127.0.0.1:8000/docs` · `http://127.0.0.1:8000/redoc`

---

### Four-Role Demo Walkthrough (Localhost)
1. **Portal Selection (`http://localhost:5173`):** Open `/` to see the 3 account portal cards (**Individual User**, **Organization**, **External User**) and separate **Admin Login** footer link.
2. **Journey 1 — Individual User:** Click **Individual User** -> **Create Individual Account** -> sign in -> upload a file -> create folder -> share with an external partner's email (`viewer`, 72h).
3. **Journey 2 — Organization:** Sign out -> click **Organization** -> **Register Organization** (Org Name + Business Email + Owner) -> navigate to **Team Members** (`org-members`) -> invite a member (`member` or `viewer`), upload a file inside **Org Files**, create both internal & external shares, and inspect **Org Activity**.
4. **Journey 3 — External User:** Open the generated share URL (`/?share=<token>`) -> click **Accept Invitation & Set Up External Account** -> set password -> land on External **Shared With Me** workspace (`Pending`, `Active`, `Expired / Revoked`) -> verify & download -> revoke link as Organization and confirm **Revoked** state & download lockout.
5. **Journey 4 — Admin:** Sign out -> click **Admin Login** at the bottom of `/` -> manage **Accounts**, **Organizations** (suspend/activate), **Files & Sharing Oversight** (force revoke), and **Email Delivery & Audit**.

### Environment Variable Names Required for Deployment
*(Names only — never commit secret values)*
- **Backend (`Render`):** `ENVIRONMENT`, `STORAGE_TYPE`, `ENCRYPTION_ENABLED`, `DATABASE_URL`, `SECRET_KEY`, `FILE_ENCRYPTION_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET_NAME`, `AWS_S3_PREFIX`, `GOOGLE_CLIENT_ID`, `RESEND_API_KEY`, `EMAIL_ENABLED`, `EMAIL_FROM`, `FRONTEND_URL`, `PUBLIC_APP_URL`, `CORS_ORIGIN_REGEX`, `TRUSTED_PROXY_IPS`, `FORWARDED_ALLOW_IPS`, *(optional)* `REDIS_URL`, *(optional)* `MONGODB_URL`.
- **Frontend (`Vercel`):** `VITE_API_URL`, `VITE_GOOGLE_CLIENT_ID`, `VITE_ENABLE_DEMO_ACCOUNTS`.

---

<a id="production-deployment"></a>
## 9. Production Deployment (Vercel + Render + Neon + S3 + Resend)

1. **Neon PostgreSQL & Alembic:** Provision the Neon PostgreSQL database (`DATABASE_URL` with `sslmode=require`), take a snapshot before modifying any populated DB, and run `python -m alembic upgrade head` from `backend/` to apply up to revision `e8a4b2c9d103`.
2. **Backend (Render via [`render.yaml`](./render.yaml) & [`backend/Dockerfile`](./backend/Dockerfile)):**
   - Deploy branch `Cibi-K`; Render builds `backend/Dockerfile` and polls `GET /api/v1/health/databases`.
   - Supply all backend environment secrets in Render Environment settings (**preserve** the existing `FILE_ENCRYPTION_KEY` used for existing S3 objects).
   - **Hosting Diagnostic Note:** Previous deployments on Render returned `x-render-routing: no-server` even when the deployment UI displayed `Live`. Treat this as a Render edge-routing / service-binding issue on the hosting control plane rather than a confirmed FastAPI application code fault (the container binds `0.0.0.0:${PORT:-8000}` and serves `/api/v1/health/databases`). Verify service logs & public Render hostname health before wiring `VITE_API_URL`.
3. **Frontend (Vercel via [`frontend/vercel.json`](./frontend/vercel.json)):**
   - Import branch `Cibi-K` with root directory `frontend/`, build command `npm run build`, output directory `dist`.
   - Set `VITE_API_URL=https://<your-render-backend>.onrender.com/api/v1`, `VITE_GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com`, and `VITE_ENABLE_DEMO_ACCOUNTS=false`.
4. **Google OAuth Console (`trustshare-517804`):** Add the live Vercel URL (`https://<your-app>.vercel.app`) to **Authorized JavaScript origins** (see [`docs/GOOGLE_OAUTH_SETUP.md`](./docs/GOOGLE_OAUTH_SETUP.md)).
5. **Resend Domain Verification:** Initially `EMAIL_FROM=TrustShare <onboarding@resend.dev>` only sends to your verified Resend owner email; verify a custom sending domain (`SPF` + `DKIM` DNS records in Resend) and update `EMAIL_FROM` + `PUBLIC_APP_URL` before opening email verification/sharing to arbitrary external users (see [`docs/EMAIL_INTEGRATION.md`](./docs/EMAIL_INTEGRATION.md)).

---

<a id="testing-instructions"></a>
## 10. Testing Instructions

```bash
# Run with uvicorn active on 127.0.0.1:8000
# Note: use STORAGE_TYPE=local if running on a host whose system clock is skewed from AWS SigV4 time
cd backend
python test_four_role_system.py             # 4-role journeys, portal guards, org RBAC, external invite lifecycle & Alembic parity
python test_e2e.py
python test_milestone2.py
python test_milestone3_task1_task2.py
python test_milestone3_tasks3_to_6.py
python test_phase1_phase2.py
python test_stage2_security_features.py
python test_stage2_1_security_hardening.py
python test_stage3_google_oauth.py        # Mocked google.oauth2.id_token verifier against live PostgreSQL
python test_stage4_email_integration.py   # Mocked resend.Emails.send + CRITICAL opt-out bypass & SKIPPED_DISABLED checks

cd ../frontend
npm run build
```

---

## 11. Current Deployment Status & Known Limitations

- **Current Status:** Milestones `1–3`, Stage `4` (Resend email integration), and the **Four-Role System** (Individual User, Organization, External User, Admin + Alembic `e8a4b2c9d103`) are implemented on `Cibi-K` and tested against live PostgreSQL 17 and the Vite production bundle. **Live production deployment to Vercel / Render / Neon awaits explicit deployment approval and resolving the Render `x-render-routing: no-server` routing issue on the hosting dashboard.**
- **Known Limitations:**
  1. **Local Windows Clock Skew vs Live AWS S3:** When running on a Windows machine whose system clock is skewed relative to UTC (`RequestTimeTooSkewed` on AWS SigV4 requests), live AWS S3 calls (`PutObject` / `HeadBucket`) return HTTP `403/502` from AWS until the Windows RTC clock matches UTC; local regression suites verify storage/crypto end-to-end with `STORAGE_TYPE=local` alongside `boto3` Stubber checks. On standard UTC Linux containers (Render), AWS S3 SigV4 time stays synchronized.
  2. **Resend Sandbox Restriction:** `onboarding@resend.dev` can only deliver to your verified Resend account email until a custom domain with verified `SPF`/`DKIM` DNS records is configured.
  3. **MongoDB & Redis Offline Locally:** Both integrations degrade cleanly to PostgreSQL and single-process memory fallbacks locally; enable a shared Redis instance (`REDIS_URL`) before scaling the Render backend to multiple workers so login/email rate limiting shares state across instances.
  4. **Previous Render Routing Error:** `x-render-routing: no-server` on the prior Render deployment must be checked in Render service settings/routing logs when re-deploying.

---

## Contributors & Attribution

- **Developer:** Cibi K (branch `Cibi-K`)
- **Internship:** Infosys Springboard Internship Program
- **Repositories:** [`springboardmentor3010s/TrustShare-Secure-File-Sharing-System`](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K) · [`cibi-k/TrustShare-Secure-File-Sharing-System`](https://github.com/cibi-k/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
- **License:** [MIT License](./LICENSE)
