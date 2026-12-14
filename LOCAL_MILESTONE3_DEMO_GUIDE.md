# TrustShare – Localhost Milestone 3 Demonstration Guide

**Project:** TrustShare – Secure File-Sharing System (Infosys Springboard Internship)  
**Active Branch:** `Cibi-K`  
**Scope:** Milestone 1, Milestone 2, and all six official Milestone 3 features running locally against **PostgreSQL 17** and **AWS S3 (`ap-south-1`)**.

---

## 1. Localhost URLs & Service Status

| Surface | Local URL | Purpose |
| :--- | :--- | :--- |
| **React Frontend (Vite)** | http://localhost:5173 | Landing page, Auth, User Vault & Milestone 3 Dashboards |
| **FastAPI Backend** | http://127.0.0.1:8000 | REST API server (`CORS` pre-configured for `http://localhost:5173`) |
| **Swagger API Docs** | http://127.0.0.1:8000/docs | Interactive OpenAPI schema and endpoint tester |
| **ReDoc API Docs** | http://127.0.0.1:8000/redoc | Structured REST API documentation |
| **Database Health API** | http://127.0.0.1:8000/api/v1/health/databases | Live status check for PostgreSQL, MongoDB, Redis, and AES-256-GCM |

### Current Infrastructure & Storage Status

| Service / Layer | Status | Verified Details |
| :--- | :--- | :--- |
| **PostgreSQL 17** | **Connected (Live)** | Running at `127.0.0.1:5432/trustshare_db` — stores users, encrypted file metadata, folders, share permissions, immutable `audit_logs`, `notifications`, and `security_events` |
| **AWS S3 Storage** | **Connected (Live)** | Private bucket `trustshare-cibi-k-2026-files` (`ap-south-1`, prefix `trustshare-vault`) authenticated via named AWS CLI profile `trustshare-dev` (`STS` IAM user `trustshare-app`) |
| **File Encryption** | **Active (Live)** | Application-level **AES-256-GCM** (`TSENC1` + HKDF-SHA256) with local 32-byte key `backend/.trustshare_local.key` + S3 bucket encryption (`AES256`) |
| **MongoDB** | **Disconnected (Offline)** | Port `27017` not running locally; application falls back safely to PostgreSQL without errors (mocked logic verified separately in unit tests) |
| **Redis** | **Disconnected (Offline)** | Port `6379` not running locally; login brute-force protection uses safe in-memory fallback + PostgreSQL token revocation (`revoked_tokens`) |
| **Email (SMTP)** | **Not Configured (Dev)** | Notifications persist in PostgreSQL as `in_app_recorded` without external email dispatch |

---

## 2. Startup Commands

### Prerequisites Check
- Ensure PostgreSQL 17 is listening on `127.0.0.1:5432` with `trustshare_db` accessible via `backend/.env`.
- Ensure AWS CLI profile `trustshare-dev` is configured locally (`aws sts get-caller-identity --profile trustshare-dev`).
- Ensure `backend/.trustshare_local.key` (32 bytes) exists locally so existing encrypted files decrypt cleanly.

### Terminal 1 — Start FastAPI Backend (`127.0.0.1:8000`)
```powershell
cd C:\Users\kcibi\.gemini\antigravity\scratch\trustshare\backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Terminal 2 — Start React Frontend (`localhost:5173`)
```powershell
cd C:\Users\kcibi\.gemini\antigravity\scratch\trustshare\frontend
npm run dev -- --port 5173 --host
```

> **Configuration Note:** `frontend/src/services/api.js` automatically defaults `API_BASE_URL` to `http://127.0.0.1:8000/api/v1` when `VITE_API_URL` is unset, and `backend/app/core/config.py` includes `http://localhost:5173` and `http://127.0.0.1:5173` in `CORS_ORIGINS`.

---

## 3. Test Accounts (Without Exposing Passwords)

No passwords or secrets are printed in documentation. On the login page (`http://localhost:5173/login`), use the built-in **quick-demo buttons** below the form:

| Quick-Demo Button | Account Email | Role | Intended Demo Use |
| :--- | :--- | :--- | :--- |
| **User** | `intern@trustshare.io` | `User` | Upload/download encrypted files, share with Admin, view `Activity` (`scope=mine`), view `Notifications`, prove RBAC blocks Admin pages (`403`) |
| **Admin** | `admin@trustshare.io` | `Admin` | Demonstrate all six Milestone 3 admin views (`Activity`, `Audit Logs`, `Notifications`, `Reports` + CSV export, `Analytics`, `Security Center`) |
| **Guest** | `guest@trustshare.io` | `Guest` | Demonstrate read-only restrictions (`403` on Admin endpoints & private modifications) |

Alternatively, click **Create account** on `/login` (`http://localhost:5173/register`) to register a fresh test account live.

---

## 4. Six Milestone 3 Demonstration Workflows (Recommended Mentor Order)

### Warm-Up Action (1 Minute — Generates Live Demo Events)
1. Open http://localhost:5173 and click **Sign in**.
2. Click the **User** quick-demo button (`intern@trustshare.io`) and click **Sign in**.
3. Notice that the navigation drawer only displays user routes (`Overview`, `My Files`, `Shared Files`, `Starred`, `Trash`, `Activity`, `Notifications`, `Settings`) — Admin links (`Audit Logs`, `Reports`, `Analytics`, `Security Center`) are hidden by RBAC.
4. *(Optional live action)* Upload a small text file (or reuse `M3_Demo_Verification.txt` already uploaded during pre-demo verification), click **Download** to show live **AES-256-GCM decryption + SHA-256 verification**, and **Share** it with `admin@trustshare.io` (`viewer` access).

---

### Workflow 1 — Activity Monitoring System (`/activity`)
1. Open **Activity** in the User sidebar (`http://localhost:5173/activity`).
   - **Expected Result:** Shows only `intern@trustshare.io` personal activities (`scope=mine`, e.g., logins, uploads, downloads, shares). Normal users cannot access system-wide activities (`GET /api/v1/activities/?scope=all` returns HTTP `403`).
2. Sign out and sign in using the **Admin** quick-demo button (`admin@trustshare.io`).
3. Open **Activity** (`http://localhost:5173/activity`).
4. Toggle between **My Activity** and **System-Wide**, filter by category/type/date, and type `M3_Demo_Verification.txt` in Search.
   - **Expected Result:** System-wide live PostgreSQL stream updates immediately, matching file and authentication events with timestamps, actor, resource, status badges, and pagination.

---

### Workflow 2 — Audit Logging Workflows (`/audit-logs`)
1. Stay signed in as **Admin** and navigate to **Audit Logs** (`http://localhost:5173/audit-logs`).
2. Highlight the **Admin-Only Immutable Security Trail** notice (compliance records persisted in PostgreSQL `audit_logs`; `DELETE`/`PATCH`/`PUT` return HTTP `403` even for admins, and normal `User`/`Guest` accounts receive `403`).
3. Filter by event type (for example `FILE_UPLOADED`, `FILE_SHARED`, `LOGIN_FAILED`, or `UNAUTHORIZED_ACCESS`) and test search/date bounds.
   - **Expected Result:** Displays exact audit rows with actor, canonical event type, resource path/filename, IP address, server-side timestamp, and outcome — without passwords, JWT tokens, AWS keys, or plaintext file contents.

---

### Workflow 3 — In-App Notifications & Security Alerts (Navbar Bell + `/notifications`)
1. Click the **Bell icon** in the top navigation bar.
   - **Expected Result:** Dropdown displays unread badge count and recent alerts (such as `FILE_SHARED`, `ACCOUNT_ACTIVITY`, `SECURITY_WARNING`, `ADMIN_ALERT`, and `SHARE_EXPIRING`).
2. Click a notification to mark it read, or click **Mark all read** to clear the unread counter to `0`.
3. Click **Open notification center** (`http://localhost:5173/notifications`).
   - **Expected Result:** Full paginated Notification History renders with read/unread indicators, honest **Delivery Status** indicator (in-app persistence active, external SMTP unconfigured in local dev), and the Admin-only **System Security Alerts** tab (`GET /api/v1/notifications/admin/security`).

---

### Workflow 4 — File Activity & Security Reports + CSV Export (`/reports`)
1. Navigate to **Reports** (`http://localhost:5173/reports`).
2. Stay on the **File Activity Report** tab:
   - Inspect summary metrics (Total Uploaded, Downloaded, Shared, Deleted, Succeeded vs. Failed Ops), **File Activity by Date**, **Most Active Users**, and the **Detailed File Operations** table.
   - Test a date filter or search query (e.g., `M3_Demo_Verification.txt`).
3. Click **Export CSV**.
   - **Expected Result:** Browser downloads `trustshare_file_activity_report.csv` generated directly from filtered PostgreSQL audit records, showing a `"CSV report downloaded"` toast.
4. Switch to the **Security Report** tab:
   - Inspect Successful vs. Failed Logins, Unauthorized Access Attempts, Permission Changes, Share Revocations, Suspicious Events by Severity, and Security Activity Over Time.
   - Click **Export CSV** to verify `trustshare_security_report.csv` downloads cleanly.

---

### Workflow 5 — Storage Analytics & Usage Monitoring Dashboard (`/analytics`)
1. Navigate to **Analytics** (`http://localhost:5173/analytics`).
2. Highlight the two clearly separated telemetry sources:
   - **PostgreSQL Metadata Estimate:** Total quota capacity (`8 GB` across users), active used storage, utilization `%`, active vs. trashed file counts, category distribution (`documents`, `images`, etc.), upload/download trends, per-user quota table, and Largest Stored Files table.
   - **AWS S3 Live Bucket Scan:** Live bucket metrics queried via `trustshare-dev` (`trustshare-cibi-k-2026-files`, region `ap-south-1`, prefix `trustshare-vault`), showing `S3: connected`, live encrypted S3 object count, and live encrypted bytes (without exposing any AWS credentials).

---

### Workflow 6 — Suspicious Activity Detection & Security Event Lifecycle (`/security`)
1. Navigate to **Security Center** (`http://localhost:5173/security`).
2. Inspect configurable detection thresholds loaded from the backend (`300s` window, thresholds for repeated failed logins, unauthorized access attempts, invalid share-token probing, download bursts, permission spikes, and distinct-IP logins).
3. In the events table, examine a controlled security detection (such as `INVALID_SHARE_TOKEN_PROBING` or `IP_AUTH_BRUTE_FORCE`) showing severity badge (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), occurrence counter (deduplicated within the active time window), actor/IP, and workflow status (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`).
4. Click **Run Detection Scan** (`POST /api/v1/security/evaluate`) to re-evaluate the active window live.
5. Click **Acknowledge** (`Ack`) or **Resolve** on a synthetic/demo security event (`PATCH /api/v1/security/events/{id}/status`).
   - **Expected Result:** Status transitions smoothly (`OPEN` -> `ACKNOWLEDGED` -> `RESOLVED`), persists in PostgreSQL `security_events`, and logs an admin audit entry without causing unintended account lockouts.

---

## 5. Milestone 3 API Endpoints Summary

| Feature | Method & Endpoint | Access | Verified Behavior |
| :--- | :--- | :--- | :--- |
| **Activity Monitoring** | `GET /api/v1/activities/` | User / Guest (`mine`), Admin (`mine` or `all`) | Filters (`search`, `activity_type`, `category`, `status`, `user_id`, `date_from`, `date_to`), pagination; `scope=all` -> `403` for non-admin |
| **Audit Logging** | `GET /api/v1/audit-logs/` | Admin only | Event/category/status/user/date filtering + pagination; non-admin -> `403` |
| **Audit Immutability** | `DELETE/PATCH/PUT /api/v1/audit-logs/{id}` | Blocked (`403`) | Rejects tampering for all roles including Admin and records `UNAUTHORIZED_ACCESS` |
| **Notifications** | `GET /api/v1/notifications/` | Recipient scoped | Lists paginated notifications isolated to `current_user.id` |
| **Unread Count** | `GET /api/v1/notifications/unread-count` | Authenticated | Lightweight badge counter for top navbar bell |
| **Mark Read / All Read** | `PATCH /api/v1/notifications/{id}/read`, `/read-all` | Owner only | Updates `is_read`; cross-user access -> `403` |
| **Admin Alerts & Status** | `GET /api/v1/notifications/admin/security`, `/delivery-status` | Admin / Auth | Admin security alert feed + honest channel delivery status (`in_app_recorded`) |
| **Activity & Security Reports** | `GET /api/v1/reports/file-activity`, `/security` | Admin only | Summary aggregations, time series, search & pagination; non-admin -> `403` |
| **CSV Report Export** | `GET /api/v1/reports/file-activity/export`, `/security/export` | Admin only | Streams `text/csv` downloads (`trustshare_file_activity_report.csv`, `trustshare_security_report.csv`) |
| **Storage Analytics** | `GET /api/v1/analytics/storage` | Admin only | Separates `postgresql_metadata_estimate` from `aws_s3_live_bucket_scan`; non-admin -> `403` |
| **Security Events** | `GET /api/v1/security/events`, `/thresholds` | Admin only | Lists deduplicated detections + configurable window thresholds |
| **Scan & Lifecycle** | `POST /api/v1/security/evaluate`, `PATCH /events/{id}/status` | Admin only | Runs manual window evaluation & transitions `OPEN` -> `ACKNOWLEDGED` -> `RESOLVED` |

---

## 6. Demo Screenshots Checklist

Capture these live views during or before the mentor call (desktop + mobile):
- [ ] **Landing & Login:** Editorial green-and-white landing hero (`"Your files. Your control."`) + `/login` quick-demo controls.
- [ ] **User Workspace & RBAC Proof:** User sidebar showing personal `Activity` & `Notifications` without Admin links.
- [ ] **Activity Monitoring (`/activity`):** Admin `System-Wide` filter showing `M3_Demo_Verification.txt` events.
- [ ] **Audit Logs (`/audit-logs`):** Immutability banner + filtered `FILE_UPLOADED` / security trail.
- [ ] **Notifications (`/notifications` + Bell):** Open bell dropdown + full history with delivery status panel.
- [ ] **Reports (`/reports`):** File Activity tab + Security Report tab + downloaded CSV confirmation toast.
- [ ] **Storage Analytics (`/analytics`):** Side-by-side PostgreSQL utilization metrics and Live AWS S3 bucket card (`connected`).
- [ ] **Security Center (`/security`):** Detection thresholds + `Run Detection Scan` result + `OPEN` / `ACKNOWLEDGED` / `RESOLVED` badges.
- [ ] **Mobile Responsive View (`390px`):** Drawer menu open on `/activity` or `/analytics` with zero horizontal overflow.

---

## 7. Known Limitations

1. **MongoDB (`27017`) and Redis (`6379`) Offline Locally:** Neither service is currently started on Windows (`health/databases` honestly reports both as `disconnected`). TrustShare handles both gracefully via PostgreSQL persistence and in-memory login rate-limiting fallback; Redis/Mongo unit helpers were verified via mocks in `test_phase1_phase2.py`.
2. **External Email Delivery Disabled in Local Dev:** Notifications operate 100% live in-app via PostgreSQL (`delivery-status` reports email provider unconfigured).
3. **Simulated Security Scenarios for Demo:** Security detections such as `INVALID_SHARE_TOKEN_PROBING` and `MULTIPLE_FAILED_LOGINS` were exercised using controlled synthetic IP headers (`198.51.100.*`) and isolated test accounts so production user lockouts are avoided.

---

## 8. Controlled Demo Data & Cleanup Instructions

No pre-existing user files or real S3 objects were modified or deleted during demo verification. Only the following clearly identifiable demo artifacts were created during live localhost testing:

- **Demo File (`intern@trustshare.io`):** `M3_Demo_Verification.txt` (`file_id`: `72ae3e79-966f-4a57-a2cb-8e6434ee7fd3`), shared with `admin@trustshare.io` (`permission_id`: `9ee6ed76-421f-49d9-a7d4-953811bc279d`).
- **Controlled Security Probe Event:** `INVALID_SHARE_TOKEN_PROBING` (`event_id`: `4097d2fe-8d70-424a-9725-4a4b6f607d9c`, `ip_address`: `198.51.100.77`, currently `RESOLVED`).

### How to Clean Up Only Newly Created Demo Data After the Presentation
1. Sign in as **User** (`intern@trustshare.io`).
2. Locate **only** `M3_Demo_Verification.txt` in **My Files**, open its menu -> **Move to Trash**.
3. Open **Trash** -> locate `M3_Demo_Verification.txt` -> click **Delete Permanently** (this removes the single demo metadata row in PostgreSQL and the corresponding encrypted object in AWS S3 while keeping all original user files intact).
4. **Do NOT manually edit or delete `audit_logs`** — audit records are immutable security history by design.

---

## 9. Latest Verified Test & Build Results

All checks below executed against the active codebase on branch `Cibi-K`:

| Check / Suite | Command | Service Mode | Result |
| :--- | :--- | :--- | :--- |
| **Milestone 1 QA Suite** | `python test_e2e.py` | Live PostgreSQL + Live AWS S3 (safe fallback for offline Mongo/Redis) | **PASSED (`16/16`)** |
| **Milestone 2 Security & Crypto Suite** | `python test_milestone2.py` | Live `127.0.0.1:8000` + PostgreSQL + AWS S3 + AES-256-GCM | **PASSED (`12/12`)** |
| **Milestone 3 Tasks 1–2 Suite** | `python test_milestone3_task1_task2.py` | Live PostgreSQL + Live AWS S3 | **PASSED** (`2/2` major sections; `exit 0`) |
| **Milestone 3 Tasks 3–6 Suite** | `python test_milestone3_tasks3_to_6.py` | Live PostgreSQL + Live AWS S3 | **PASSED** (`5/5` major sections; `exit 0`) |
| **Phase 1 & 2 Connectivity Suite** | `python test_phase1_phase2.py` | Live PG + AWS S3 (`5` integration checks) + Mock Mongo/Redis/Stubber/ProdFailSafe (`4` unit checks) | **PASSED** (`exit 0`) |
| **Live HTTP Localhost M3 Verification** | `verify_m3_demo.py` against `:8000` & `:5173` | Live FastAPI + Live Vite + PG + AWS S3 | **PASSED** (`exit 0`) |
| **Interactive Browser UI Walkthrough** | Playwright browser on `http://localhost:5173/` | Live UI across User & Admin, CSV download, `390x844` mobile check | **PASSED (`0` console errors, `0` unexpected HTTP errors)** |
| **Frontend Production Build** | `npm run build` (`vite build`) | Offline Vite/Rollup bundle (`1665` modules) | **PASSED (`exit 0`, built in `10.07s`)** |

---

## 10. Troubleshooting

- **Backend fails on port 8000 (`Address already in use`):** Check `netstat -ano | findstr :8000`; keep only one `uvicorn` process running, or stop the old PID before restarting.
- **Database health shows PostgreSQL error:** Verify the Windows PostgreSQL 17 service is running and accepting TCP connections on `127.0.0.1:5432` matching `backend/.env`.
- **AWS S3 Analytics or Upload fails:** Confirm the local AWS CLI named profile `trustshare-dev` works (`aws sts get-caller-identity --profile trustshare-dev`) and `backend/.env` matches bucket `trustshare-cibi-k-2026-files` (`ap-south-1`).
- **CORS blocked in browser:** Access the frontend strictly via `http://localhost:5173` (or `http://127.0.0.1:5173`), not `file://` or an unconfigured port.
- **Decryption fails on existing files:** Ensure `backend/.trustshare_local.key` is intact and has not been deleted or replaced.
