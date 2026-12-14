# TrustShare – Evidence-Based Milestone 3 Project Audit

**Project:** TrustShare – Secure File-Sharing System  
**Program:** Infosys Springboard Internship Program  
**Git Branch:** `Cibi-K` (HEAD `4ce5fe4`, synchronized with `origin/Cibi-K`, clean working tree before this audit file)  
**Audit Date:** 2026-12-14  
**Policy During Audit:** Strictly read-only inspection across source code; zero application files, branches, or databases modified.

---

## 1. Existing Architecture & Verified Inventory

### 1.1 Git & Environment State
- Active local branch: `Cibi-K` (`4ce5fe4`), tracking `origin/Cibi-K` (no unpushed source edits; `main` untouched).
- Protected untracked/ignored runtime secrets verified via `.gitignore`: `.env`, `backend/.env`, `frontend/.env`, `*.key`, `backend/.trustshare_local.key`, `*.db`, `node_modules/`, `dist/`, `.vercel/`.

### 1.2 Backend FastAPI Architecture (`backend/`)
- **Entry Point & Security Middleware:** [`backend/app/main.py`](backend/app/main.py) initializes SQLAlchemy tables, runs `ensure_milestone2_schema()`, verifies AES-256 master key readiness, seeds demo users (`Admin`, `User`, `Guest`), attaches HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`), and configures CORS (`CORS_ORIGINS`, `FRONTEND_URL`, `CORS_ORIGIN_REGEX`).
- **Configuration & Crypto Core (`backend/app/core/`):**
  - [`config.py`](backend/app/core/config.py): `Settings` class reading `SECRET_KEY`, `FILE_ENCRYPTION_KEY`, `DATABASE_URL`, `AWS_*`, `SUSPICIOUS_*` thresholds, `FRONTEND_URL`, and `CORS_ORIGIN_REGEX`.
  - [`encryption.py`](backend/app/core/encryption.py): Per-file HKDF-SHA256 derived AES-256-GCM encryption inside `TSENC1` envelopes (`6B` magic + `16B` salt + `12B` nonce + ciphertext/tag).
  - [`database.py`](backend/app/core/database.py): SQLAlchemy engine + non-destructive `ensure_milestone2_schema()` column/index migrations.
  - [`mongodb.py`](backend/app/core/mongodb.py) & [`redis_client.py`](backend/app/core/redis_client.py): Non-blocking optional connectors with 30-second cooldown fallback.
- **Database Models & Live PostgreSQL Schema (`trustshare_db`, `127.0.0.1:5432`):**

| Table | SQLAlchemy Model File | Observed Row Count | Key Verified Columns |
| :--- | :--- | :---: | :--- |
| `users` | `backend/app/models/user.py` | 8 | `id`, `email`, `full_name`, `hashed_password`, `role`, `storage_quota_bytes`, `storage_used_bytes`, `is_active` |
| `folders` | `backend/app/models/folder.py` | 1 | `id`, `owner_id`, `parent_id`, `name`, `color_code` |
| `files` | `backend/app/models/file.py` | 5 | `id`, `owner_id`, `folder_id`, `filename`, `original_name`, `storage_path`, `mime_type`, `file_size_bytes`, `file_hash`, `is_encrypted`, `encryption_algorithm`, `storage_provider`, `is_starred`, `is_trashed` |
| `file_permissions` | `backend/app/models/permission.py` | 7 | `id`, `file_id`, `shared_with_user_id`, `shared_with_email`, `created_by_user_id`, `access_level`, `share_token`, `expires_at`, `is_revoked` |
| `audit_logs` | `backend/app/models/audit.py` | 615 | `id`, `user_id`, `file_id`, `action`, `ip_address`, `user_agent`, `details`, `created_at`, `username`, `activity_category`, `resource`, `status` |
| `revoked_tokens` | `backend/app/models/revoked_token.py` | 46 | `jti`, `user_id`, `revoked_at` |
| `notifications` | `backend/app/models/notification.py` | 64 | `id`, `recipient_user_id`, `notification_type`, `severity`, `title`, `description`, `resource`, `is_read`, `read_at`, `is_admin_alert`, `created_at`, `delivery_channel`, `delivery_status` |
| `security_events` | `backend/app/models/security_event.py` | 24 | `id`, `event_type`, `severity`, `user_id`, `username`, `ip_address`, `resource`, `description`, `detection_reason`, `dedup_key`, `occurrence_count`, `status`, `notification_dispatched`, `detected_at`, `last_seen_at` |

- **Storage & Auxiliary Infrastructure:**
  - **AWS S3 (`trustshare-cibi-k-2026-files`, `ap-south-1`, `trustshare-dev`):** Live connected (`3` objects, `171,960` bytes total verified during audit).
  - **MongoDB (`27017`) & Redis (`6379`):** Ports closed locally on Windows (`CLOSED` / `disconnected`); safe SQL/memory fallbacks active.

### 1.3 Verified Backend API Surface (`app.routes`)
- **Authentication & Account (`backend/app/api/v1/endpoints/auth.py`):**
  - `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/login-form`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`
  - Admin Governance: `GET /api/v1/auth/users`, `PATCH /api/v1/auth/users/{user_id}/status`, `GET /api/v1/auth/audit-logs`, `GET /api/v1/auth/audit-logs/mongodb`
- **Folders & Files (`folders.py`, `files.py`):**
  - Folders: `GET /api/v1/folders/`, `POST /api/v1/folders/`, `DELETE /api/v1/folders/{folder_id}`
  - Files: `GET /api/v1/files/`, `POST /api/v1/files/upload`, `GET /api/v1/files/{file_id}`, `GET /api/v1/files/{file_id}/download`, `GET /api/v1/files/{file_id}/preview`, `GET /api/v1/files/{file_id}/presigned-url`, `POST /api/v1/files/{file_id}/verify`, `PATCH /api/v1/files/{file_id}`, `DELETE /api/v1/files/{file_id}`
  - Sharing: `POST /api/v1/files/{file_id}/share`, `GET /api/v1/files/{file_id}/shares`, `PATCH /api/v1/files/{file_id}/shares/{permission_id}`, `DELETE /api/v1/files/shares/{permission_id}`, `GET /api/v1/files/shared-with-me`, `GET /api/v1/files/shared/{share_token}`
- **Dashboard & Health (`dashboard.py`, `health.py`):**
  - `GET /api/v1/dashboard/stats`, `GET /api/v1/health/databases`, `GET /`
- **Milestone 3 Modules (`activities.py`, `audit_logs.py`, `notifications.py`, `reports.py`, `analytics.py`, `security.py`):**
  - Activities: `GET /api/v1/activities/` + `PUT`/`PATCH`/`DELETE /api/v1/activities/{activity_id}` (`403` immutability guard)
  - Audit Logs: `GET /api/v1/audit-logs/` + `DELETE /api/v1/audit-logs/` & `PUT`/`PATCH`/`DELETE /api/v1/audit-logs/{log_id}` (`403` guard)
  - Notifications: `GET /api/v1/notifications/`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/read-all`, `PATCH /api/v1/notifications/{notification_id}/read`, `GET /api/v1/notifications/admin/security`, `GET /api/v1/notifications/delivery-status`
  - Reports (Admin): `GET /api/v1/reports/file-activity`, `GET /api/v1/reports/file-activity/export`, `GET /api/v1/reports/security`, `GET /api/v1/reports/security/export`
  - Analytics (Admin): `GET /api/v1/analytics/storage`
  - Security Center (Admin): `GET /api/v1/security/events`, `GET /api/v1/security/thresholds`, `POST /api/v1/security/evaluate`, `PATCH /api/v1/security/events/{event_id}/status`

### 1.4 Frontend UI Architecture & Theme Audit (`frontend/`)
- **Stack:** React `18.3.1`, Vite `5.4.9`, Tailwind CSS `3.4.14`, Axios `1.7.7`, Lucide Icons (`frontend/package.json`).
- **Theme & Design Tokens (`frontend/index.html`, `frontend/tailwind.config.js`, `frontend/src/index.css`):** Already styled in **Classic Editorial × Green Liquid Glass Morphism** (`#166534`, `#15803D`, `#0B2418`, `#101722`, `#172235`, `#344256`, `#F7F8FA`, `#DCFCE7`, `#E5E7EB`) with `Newsreader`, `Plus Jakarta Sans`/`Inter`, and `JetBrains Mono`.
- **Pages & Reusable Primitives (`frontend/src/components/`):**
  - Public: `landing/LandingPage.jsx`, `auth/LoginForm.jsx`, `auth/RegisterForm.jsx`, `files/SharedLinkLanding.jsx`
  - Shell & Nav: `layout/Sidebar.jsx` (shared-element Liquid Pill indicator across Overview, My Files, Shared Files, Starred, Trash, Activity, Notifications, Settings + Admin governance tabs), `layout/Navbar.jsx` (bell dropdown + profile menu)
  - Workspace & Governance: `dashboard/*`, `files/*` (incl. `FilePreviewModal.jsx`), `activity/ActivityMonitoringView.jsx`, `notifications/NotificationsView.jsx`, `settings/SettingsView.jsx`, `admin/AuditLogsView.jsx`, `admin/AdminGovernanceView.jsx`, `reports/ReportsView.jsx`, `analytics/StorageAnalyticsView.jsx`, `security/SecurityMonitoringView.jsx`
  - UI Primitives & SEO: `ui/Button.jsx`, `ui/Input.jsx`, `ui/Modal.jsx` (native `<dialog>`), `ui/ProgressBar.jsx`, `ui/EditorialHeading.jsx`, `ui/SkeletonCard.jsx`, `ui/SplitConfirmButton.jsx`, `utils/seo.js` (`noindex, nofollow` on private/share views).

---

## 2. Official Milestone 1–3 Requirement Audit Status

| Milestone / Task | Audit Status | Verified Evidence |
| :--- | :--- | :--- |
| **Milestone 1 & 2 Baseline** (Auth, RBAC, AES-256-GCM, SHA-256, Folders, Sharing, Revocation, AWS S3) | **VERIFIED COMPLETE** | Verified across `test_e2e.py`, `test_milestone2.py`, and `test_phase1_phase2.py` against live PG 17 + AWS S3 |
| **M3 Task 1 — Activity Monitoring System** | **VERIFIED COMPLETE** | Centralized PG `audit_logs` + `activities.py` filters/pagination/IDOR isolation + `ActivityMonitoringView.jsx` |
| **M3 Task 2 — Audit Logging Workflows** | **VERIFIED COMPLETE** | Immutable `audit_logs` (`403` mutation guard), redaction (`sanitize_text`), Admin `AuditLogsView.jsx` |
| **M3 Task 3 — Notification & Security Alert System** | **VERIFIED COMPLETE** *(In-App)* | PG `notifications`, share/permission/revocation/expiry reminders (`SHARE_EXPIRING`), `delivery-status` reporting Email unconfigured honestly, Bell dropdown + `NotificationsView.jsx` |
| **M3 Task 4 — File Activity & Security Reports** | **VERIFIED COMPLETE** | Aggregated PG reports + `search`/`page`/`page_size` pagination + CSV exports (`reports.py`, `ReportsView.jsx`) |
| **M3 Task 5 — Storage Analytics & Usage Dashboard** | **VERIFIED COMPLETE** | PG metadata capacity/quota/user/category/trends distinctly separated from live AWS S3 `list_objects_v2` scan (`analytics_service.py`, `StorageAnalyticsView.jsx`) |
| **M3 Task 6 — Suspicious Activity Detection** | **VERIFIED COMPLETE** | 7 deterministic rolling-window rules, severity grading, window dedup (`dedup_key`), Admin triage (`detection_service.py`, `SecurityMonitoringView.jsx`) |
| **Green Liquid Glass UI & Interactive Features** | **VERIFIED COMPLETE** | Editorial Landing Page, Liquid Pill sidebar, native `<dialog>`, Split-Confirm, File Preview, Settings, lazy code-splitting, Vite build PASS |
| **Vercel & Cloud Production Deployment** | **BLOCKED** *(Config Mismatch + CLI Auth)* | `frontend/vercel.json` + `.env.example` exist, but live deploy is blocked (see Section 4) |

---

## 3. Audit Test Execution Results (Current Unmodified Repo `4ce5fe4`)

- `backend/test_e2e.py`: **16 / 16 PASS** (`exit=0`) — Live PostgreSQL 17 + AWS S3.
- `backend/test_milestone2.py`: **12 / 12 PASS** (`exit=0`) — Live Uvicorn (`127.0.0.1:8000`) + `/api/v1/health/databases` (`200`) + PG 17 + AWS S3.
- `backend/test_milestone3_task1_task2.py`: **PASS** (`exit=0`, 2 group suites) — Live PG 17 + AWS S3.
- `backend/test_milestone3_tasks3_to_6.py`: **PASS** (`exit=0`, 5 group suites covering Tasks 3–6, preview, delivery-status, share-expiry reminder, report pagination, profile/password rotation) — Live PG 17 + AWS S3.
- `backend/test_phase1_phase2.py`: **PASS** (`exit=0`, 5 live AWS STS/S3/PG checks + 3 mocked unit checks for offline MongoDB, offline Redis & boto3 Stubber).
- `frontend` (`npm run build`): **PASS** (`✓ 1665 modules transformed`, `13.02s`, `0` errors, bundle in `frontend/dist/`).

---

## 4. Identified Gaps, Configuration Issues & Deployment Blockers

1. **CRITICAL DEPLOYMENT BUG — Environment Variable Name Mismatch in [`render.yaml`](render.yaml):**
   - Line 22 defines `ENCRYPTION_MASTER_KEY`, whereas [`backend/app/core/config.py`](backend/app/core/config.py) (`line 28`) and [`backend/app/core/encryption.py`](backend/app/core/encryption.py) (`line 52`) require **`FILE_ENCRYPTION_KEY`**.
   - **Impact:** On a clean cloud container deploy using `render.yaml`, `ENCRYPTION_MASTER_KEY` is ignored and `get_master_key()` falls back to creating an ephemeral `.trustshare_local.key` inside container disk — causing encrypted S3 files to fail decryption after container restart/redeploy.
2. **BLOCKER — Vercel Authentication & Remote Backend Provisioning:**
   - Executing `vercel whoami` returned: `Logged out. Run vercel deploy --temporary to create a temporary deployment you can claim later, or vercel login to log in.`
   - Local PostgreSQL (`127.0.0.1:5432`) and local AWS CLI profile (`trustshare-dev`) cannot be accessed by Vercel Edge or remote browsers until the FastAPI backend + managed PostgreSQL database are hosted externally and `VITE_API_URL` is configured in Vercel.
3. **Environment Status — MongoDB & Redis Daemons Offline:**
   - Ports `27017` and `6379` are closed locally; `/api/v1/health/databases` reports `"status": "degraded"` globally solely because MongoDB and Redis report `"disconnected"`, while PostgreSQL and S3 are `"connected"`.
4. **Routing Limitation (Tab State vs URL Paths):**
   - Authenticated routes currently switch in-memory React tab state (`currentTab` in `App.jsx`) rather than push-state URL paths (`/overview`, `/files`, `/settings`), so browser back/forward history inside workspace views isn't mapped to distinct URL segments (public `/?share=<token>` works via query param).

---

## 5. Prioritized Remediation & Deployment Plan (Awaiting Approval Before Any Code Edit)

1. **Priority 1 (Deploy Config Bugfix — 1 file edit):** Update [`render.yaml`](render.yaml) line 22 from `ENCRYPTION_MASTER_KEY` to `FILE_ENCRYPTION_KEY` so cloud deployments persist AES-256-GCM keys cleanly.
2. **Priority 2 (Backend & Cloud DB Deployment — User Action Required):** Deploy [`render.yaml`](render.yaml) / [`backend/Dockerfile`](backend/Dockerfile) with managed PostgreSQL (`DATABASE_URL`), AWS IAM env credentials, `FILE_ENCRYPTION_KEY`, `SECRET_KEY`, and `FRONTEND_URL`.
3. **Priority 3 (Vercel Frontend Publish — User Auth Required):** Run `vercel login` (or import `frontend/` from branch `Cibi-K` in the Vercel UI), configure `VITE_API_URL=https://<backend-host>/api/v1`, deploy preview, and verify login + encrypted upload/preview/share end-to-end.
4. **Priority 4 (Optional UX Enhancement if Requested):** Sync `currentTab` with URL hash/paths via `window.history.pushState` / `popstate` in `App.jsx`, or enable local MongoDB & Redis containers via Docker when WSL2 is installed.
