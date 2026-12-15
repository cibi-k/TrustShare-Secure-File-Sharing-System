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
- **Final Stage – Production deployment and verification (Configured for Vercel & Render; awaiting manual platform authorization)**

<div align="center">

**An enterprise-ready encrypted file-sharing platform featuring React 18 + Vite, FastAPI, PostgreSQL + Alembic, AES-256-GCM encryption on AWS S3, SHA-256 integrity checks, HttpOnly refresh-cookie JWT + Google OAuth 2.0, Resend transactional email workflows, immutable audit logs, and real-time suspicious activity monitoring.**

[![Branch](https://img.shields.io/badge/Branch-Cibi--K-166534?style=flat-square)](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
[![React](https://img.shields.io/badge/React-18.3-15803D?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-15803D?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17_%2B_Alembic-166534?style=flat-square&logo=postgresql&logoColor=white)](./docs/DATABASE_SCHEMA.md)
[![AWS S3](https://img.shields.io/badge/AWS_S3-AES--256--GCM-15803D?style=flat-square&logo=amazonaws&logoColor=white)](./docs/CLOUD_STORAGE_AND_DATABASE_GUIDE.md)
[![Resend](https://img.shields.io/badge/Email-Resend-166534?style=flat-square)](./docs/EMAIL_INTEGRATION.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-DCFCE7?style=flat-square&labelColor=166534)](./LICENSE)

[Overview](#project-overview) · [Timeline](#milestone-progress-timeline) · [Architecture](#system-architecture) · [Features](#main-features) · [Security](#security-implementation) · [Setup & Config](#how-to-run-the-project) · [Deployment](#production-deployment) · [Testing](#testing-instructions)

</div>

---

<a id="project-overview"></a>
## 1. Project Overview

**TrustShare – Secure File-Sharing System** is a full-stack secure collaboration platform built under the **Infosys Springboard Internship Program** on branch `Cibi-K`. It enables authenticated users and teams to upload, encrypt, organize, share, verify, and audit files inside a green-and-white (`#166534`, `#15803D`, `#DCFCE7`) workspace.

- **Problem Solved:** Traditional ad-hoc file sharing exposes unencrypted files, lacks download accountability, allows lingering access links, and provides weak visibility into unauthorized probing or compromised credentials.
- **Solution Architecture:** Files pass extension, size, and atomic storage-quota validation, get checksummed (`SHA-256`), wrapped in per-file HKDF-derived `AES-256-GCM` (`TSENC1`) envelopes, and stored on private AWS S3 (`trustshare-cibi-k-2026-files`) alongside PostgreSQL access policies, HttpOnly session management, Google OAuth, and Resend email alerts.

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
    FE["React 18 + Vite SPA\n(Vercel)"] -->|"HTTPS + Bearer JWT\n+ HttpOnly Refresh Cookie"| API["FastAPI Backend\n(Render / Uvicorn Trusted Proxy)"]

    API --> AUTH["Auth, RBAC, Google OAuth\n& Email Token Engine"]
    API --> CRYPTO["AES-256-GCM + HKDF\n+ SHA-256 Integrity Engine"]
    API --> PG[("PostgreSQL + Alembic\n(Users, Files, Shares, Audits, Tokens)")]
    CRYPTO --> S3[("Private AWS S3 Bucket\n(Encrypted TSENC1 Objects)")]
    AUTH --> RESEND["Resend Email API\n(Verification, Reset, Shares, Alerts)"]
    AUTH -.-> AUX[("Optional Redis & MongoDB\n(Safe Memory/PG Fallback Offline)")]

    classDef primary fill:#15803D,stroke:#166534,color:#FFFFFF,stroke-width:1.5px;
    classDef soft fill:#DCFCE7,stroke:#15803D,color:#166534,stroke-width:1.5px;
    classDef neutral fill:#F8FAFC,stroke:#CBD5E1,color:#334155,stroke-width:1.5px;

    class FE,API primary;
    class AUTH,CRYPTO,PG,S3,RESEND soft;
    class AUX neutral;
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

<a id="production-deployment"></a>
## 9. Production Deployment (Vercel + Render + Integrations)

1. **PostgreSQL & Alembic:** Provision managed PostgreSQL, take a snapshot before modifying any populated database, and run `python -m alembic upgrade head` from `backend/`.
2. **Backend (Render via [`render.yaml`](./render.yaml) & [`backend/Dockerfile`](./backend/Dockerfile)):**
   - Deploy branch `Cibi-K`; Render reads `render.yaml` (`ENVIRONMENT=production`, `STORAGE_TYPE=s3`, trusted private proxy CIDRs, `--proxy-headers`, health check `/api/v1/health/databases`).
   - Supply secrets cleanly via Render Environment dashboard: `DATABASE_URL`, `SECRET_KEY`, `FILE_ENCRYPTION_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET_NAME`, `GOOGLE_CLIENT_ID`, `RESEND_API_KEY`, `EMAIL_FROM`, `FRONTEND_URL`, and `PUBLIC_APP_URL`.
3. **Frontend (Vercel via [`frontend/vercel.json`](./frontend/vercel.json)):**
   - Import branch `Cibi-K` with root directory `frontend/`, build command `npm run build`, output directory `dist`.
   - Set `VITE_API_URL=https://<your-render-backend>.onrender.com/api/v1` and `VITE_GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com`.
4. **Google OAuth Console (`trustshare-517804`):** Add the live Vercel URL (`https://<your-app>.vercel.app`) to **Authorized JavaScript origins** (see [`docs/GOOGLE_OAUTH_SETUP.md`](./docs/GOOGLE_OAUTH_SETUP.md)).
5. **Resend Domain Verification:** Initially `EMAIL_FROM=TrustShare <onboarding@resend.dev>` only sends to your verified Resend owner email; verify a custom sending domain (`SPF` + `DKIM` DNS records in Resend) and update `EMAIL_FROM` + `PUBLIC_APP_URL` before opening email verification/sharing to arbitrary external users (see [`docs/EMAIL_INTEGRATION.md`](./docs/EMAIL_INTEGRATION.md)).

---

<a id="testing-instructions"></a>
## 10. Testing Instructions

```bash
# Run with uvicorn active on 127.0.0.1:8000 (set EMAIL_ENABLED=false for legacy M1-S3 runs so fake test addresses do not hit Resend)
cd backend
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

- **Current Status:** All Milestones `1–3` and Stage `4` (Resend email integration + trusted proxy-header hardening + Google OAuth) are **verified locally** across PostgreSQL 17 (`d7f3c9e1a204`), private AWS S3 (`trustshare-cibi-k-2026-files`), Vite production build, and live Resend API acceptance (`onboarding@resend.dev` → verified owner address). **Live public Vercel/Render hosting is configured in code and awaiting manual cloud account authentication/deployment.**
- **Known Limitations:**
  1. **Resend Sandbox Restriction:** `onboarding@resend.dev` can only deliver to your verified Resend account email until a custom domain with verified `SPF`/`DKIM` DNS records is configured.
  2. **MongoDB & Redis Offline Locally:** Both integrations degrade cleanly to PostgreSQL and single-process memory fallbacks locally; enable a shared Redis instance (`REDIS_URL`) before scaling the Render backend to multiple workers so login/email rate limiting shares state across instances.
  3. **Live Inbox Confirmation Scope:** Send-only `RESEND_API_KEY` confirms Resend API acceptance (`message_id`) rather than downstream Gmail inbox delivery via API.
  4. **Unverified Registration Login Policy:** Newly registered unverified accounts retain login access (`email_verified: false` surfaced in UI) to preserve Milestone 1–3 compatibility unless strict login gating is later enabled.

---

## Contributors & Attribution

- **Developer:** Cibi K (branch `Cibi-K`)
- **Internship:** Infosys Springboard Internship Program
- **Repositories:** [`springboardmentor3010s/TrustShare-Secure-File-Sharing-System`](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K) · [`cibi-k/TrustShare-Secure-File-Sharing-System`](https://github.com/cibi-k/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
- **License:** [MIT License](./LICENSE)
