# TrustShare – Milestone 3 Initial Codebase & Deployment Audit

**Project:** TrustShare – Secure File-Sharing System  
**Program:** Infosys Springboard Internship Program  
**Branch:** `Cibi-K`  
**Audit Date:** 2026-12-14  
**Scope:** Existing codebase baseline prior to Milestone 3 gap closure, Classic Editorial × Green Liquid Glass transformation, and Vercel deployment preparation.

---

## 1. Existing Architecture & Inventory

### 1.1 Git & Environment State
- Active Git branch: `Cibi-K` (HEAD `b400026`, matching `origin/Cibi-K` and `personal/Cibi-K`), clean working tree.
- Remotes: `origin` (internship repo) and `personal` (personal mirror); `main` is untouched.
- Local services verified: PostgreSQL 17 (`127.0.0.1:5432/trustshare_db`) and AWS S3 (`trustshare-cibi-k-2026-files` in `ap-south-1` via `trustshare-dev` CLI profile). MongoDB (`27017`) and Redis (`6379`) remain offline locally (no Docker daemon/WSL2 active).

### 1.2 Backend FastAPI Modules (`backend/app/`)
- **Entry & Security (`app/main.py`, `app/core/`):** FastAPI app with CORS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, AES-256-GCM master-key envelope (`TSENC1`), bcrypt password hashing, JWT bearer auth with DB + Redis revocation, and `ensure_milestone2_schema` additive migrations.
- **SQLAlchemy Models (`app/models/`):**
  - `users` (`User`) — roles (`Admin`, `User`, `Guest`), `storage_quota_bytes`, `storage_used_bytes`, `is_active`
  - `folders` (`Folder`) — hierarchical `parent_id`, `color_code`
  - `files` (`File`) — `filename`, `original_name`, `file_hash` (SHA-256), `is_encrypted`, `encryption_algorithm`, `storage_provider` (`s3` | `local`), `is_starred`, `is_trashed`
  - `file_permissions` (`FilePermission`) — expiring/revocable share tokens & user-email targets
  - `audit_logs` (`AuditLog`) — immutable event log with `username`, `activity_category`, `resource`, `status`, `ip_address`, `user_agent`
  - `revoked_tokens` (`RevokedToken`) — persisted JWT jti revocation
  - `notifications` (`Notification`) — recipient-scoped notification feed & Admin alerts
  - `security_events` (`SecurityEvent`) — rule-based detection alerts with `dedup_key`, `occurrence_count`, `status`
- **API v1 Routers (`app/api/v1/router.py`):** `/auth`, `/folders`, `/files`, `/dashboard`, `/activities`, `/audit-logs`, `/notifications`, `/reports`, `/analytics`, `/security`, `/health`.

### 1.3 Frontend React + Vite + Tailwind Modules (`frontend/src/`)
- Single-page React 18.3.1 + Vite 5.4.9 + Tailwind 3.4.14 app (`lucide-react`, `axios`), bundled with Google `Inter` font.
- Existing components: `Sidebar`, `Navbar` (with notification bell popover), `LoginForm`, `RegisterForm`, `StorageStatsWidget`, `CategoryGrid`, `RecentFilesTable`, `RecentActivityList`, `FileManagementView`, `SharedWithMeView`, `SharedLinkLanding`, `FileDetailsDrawer`, `FileShareModal`, `FolderManagerModal`, `UploadModal`, `ActivityMonitoringView`, `AuditLogsView`, `NotificationsView`, `ReportsView`, `StorageAnalyticsView`, `SecurityMonitoringView`, `AdminGovernanceView`, and UI primitives (`Button`, `Input`, `Modal`, `ProgressBar`).

---

## 2. Milestone 3 Task & Transformation Audit Matrix

| Area | Audit Status | Verified Evidence & Identified Gaps |
| :--- | :--- | :--- |
| **Task 1 — Activity Monitoring System** | **VERIFIED COMPLETE** *(with minor enhancements needed)* | Events persist in `audit_logs` via `record_event()`, support filtering (`user_id`, `action`, synonym expansion, date bounds), pagination, and IDOR isolation. **Gap:** File inline preview (`/files/{id}/preview`) and account password/profile updates were missing, so those two event sources are not yet wired. |
| **Task 2 — Audit Logging Workflows** | **VERIFIED COMPLETE** | Immutable `audit_logs` with `403` guards on PATCH/PUT/DELETE, Admin search/pagination, JWT/`AKIA`/secret sanitization, and single-request deduplication tested on live PostgreSQL 17. |
| **Task 3 — Notifications & Security Alerts** | **PARTIALLY IMPLEMENTED** | Recipient-scoped CRUD, mark-read, mark-all-read, Admin alerts, and detection integration exist. **Gaps:** Lacks explicit `delivery_channel` / `delivery_status` fields on notifications (`in_app` vs unconfigured SMTP/email honesty), expiring-share reminder generation (`SHARE_EXPIRING_SOON`), and file-access owner alerts if requested. |
| **Task 4 — File Activity & Security Reports** | **PARTIALLY IMPLEMENTED** | Admin-only aggregated file-activity and security reports + CSV downloads work on live PostgreSQL. **Gaps:** Operations table in report responses caps at fixed slice without dedicated `search` or `page`/`page_size` pagination controls on report detail lists. |
| **Task 5 — Storage Analytics Dashboard** | **VERIFIED COMPLETE** | Calculates quota, active usage, deleted/trashed counts without double-counting, category & user breakdowns, largest files, trends, and explicitly separates PostgreSQL estimates from live AWS S3 `list_objects_v2` object/byte counts. |
| **Task 6 — Suspicious Activity Detection** | **VERIFIED COMPLETE** | 7 explainable rule-based detectors (`MULTIPLE_FAILED_LOGINS`, `IP_AUTH_BRUTE_FORCE`, `REPEATED_UNAUTHORIZED_ACCESS`, `INVALID_SHARE_TOKEN_PROBING`, `UNUSUAL_DOWNLOAD_FREQUENCY`, `REPEATED_PERMISSION_CHANGES`, `SUSPICIOUS_ACCOUNT_ACCESS`), configurable thresholds, severities, window dedup, and Admin resolution workflow. |
| **Website UI/UX Transformation** | **NOT IMPLEMENTED** | Uses standard Inter SaaS cards, lacks **Classic Editorial × Green Liquid Glass Morphism** palette/typography (`#0B2418`, `#166534`, `#15803D`, `#F7F8FA`, serif display font), lacks public **Landing Page**, lacks **`Settings`** & security account controls, lacks **shared-element liquid pill navigation**, native `<dialog>` modals, **split-confirm** destructive controls, inline **File Preview** modal, and **Dashboard** active-share/security/notification widgets. |
| **SEO & Metadata Governance** | **NOT IMPLEMENTED** | Static `<title>` in `index.html`; missing route-aware descriptions/Open Graph tags on public routes and `noindex, nofollow` protection on private/shared routes. |
| **Vercel & Production Deployment** | **BLOCKED** *(CLI Auth + External Backend Host)* | No `vercel.json` SPA rewrite or `frontend/.env.example`. `vercel whoami` returned `Error: The specified token is not valid. Use vercel login to generate a new token.` In addition, the FastAPI backend + `trustshare-dev` local AWS CLI profile + local `127.0.0.1:5432` PostgreSQL database require an external persistent Python/Docker host (Render/Railway/Fly/EC2) and remote DB/IAM env vars before Vercel preview/prod can connect end-to-end. |

---

## 3. Security & Accessibility Findings

1. **Inline Destructive Confirmations (`window.confirm`):** Trash deletion and folder removal currently invoke blocking `window.confirm()`. Replacing with an accessible **Split-Confirm** UI control + native `<dialog>` confirmation improves UX and WCAG predictability.
2. **Legacy Custom Backdrop Modal (`Modal.jsx`):** Uses `<div role="dialog">` without top-layer promotion, `overscroll-behavior: contain`, or native light-dismiss fallback (`closedby`). Will refactor to native `<dialog>` with React wrapper compatibility.
3. **File Preview Safety (`FilePreviewModal`):** Must fetch decrypted bytes as authenticated Blob or UTF-8 text and render strictly via safe DOM (`<img>` object URL, `<iframe title=...>` blob PDF, `<pre>` text/code — never `dangerouslySetInnerHTML`) while blocking active script/HTML execution on previewed HTML/SVG blobs or sanitizing via `<pre>` source view!
4. **Password/Token Exclusion:** Backend logs already redact secrets via `sanitize_text()`. New `/auth/me` and `/auth/change-password` endpoints must never log plaintext passwords in audit entries.
5. **Private Search Indexing:** Authenticated workspace views and `?share=` tokens must dynamically set `<meta name="robots" content="noindex, nofollow">`.

---

## 4. Phased Remediation & Execution Plan

1. **Backend Enhancements (Milestone 3 Gap Closure):**
   - Add `GET /api/v1/files/{file_id}/preview` (decrypt, verify SHA-256, log `FILE_ACCESSED`, inline safe headers / `X-Content-Type-Options: nosniff`).
   - Add `PATCH /api/v1/auth/me` (profile update) and `POST /api/v1/auth/change-password` (`ACCOUNT_ACTIVITY` audit + user notification).
   - Add `delivery_channel` & `delivery_status` columns (additive migration) to `notifications`, explicit non-configured email reporting on `/notifications/delivery-status`, and deduplicated `generate_expiring_share_reminders` for shares expiring within 24h.
   - Add `active_share_links_count` to `/dashboard/stats`.
   - Add `search`, `page`, and `page_size` pagination support on `/api/v1/reports/file-activity` and `/api/v1/reports/security`.
2. **Frontend Design System & Full Transformation:**
   - Establish **Classic Editorial × Green Liquid Glass Morphism** tokens, serif + sans + mono typography, frosted/smoked optical surfaces, `.skeleton[aria-busy="true"]`, native `<dialog>`, View Transitions / reduced-motion CSS, responsive refinements, and SEO metadata helper.
   - Build Public **Landing Page**, refreshed **Login / Register** screens, **Overview** dashboard, **Shared-Element Liquid Pill Navigation** (`Overview`, `My Files`, `Shared Files`, `Activity`, `Audit Logs`, `Notifications`, `Security Center`, `Analytics`, `Settings`, plus `Starred`, `Trash`, `Admin Panel`), **FilePreviewModal**, **SettingsView**, and **Split-Confirm** destructive controls.
3. **Testing, Documentation & GitHub Sync:**
   - Extend automated pytest/Python suites for all new endpoints and edge cases, verify production build and responsive/UI behavior, update all 10 required documentation files accurately, and push strictly to `Cibi-K`.
4. **Deployment Preparation:**
   - Add `frontend/vercel.json`, `frontend/.env.example`, and `DEPLOYMENT_GUIDE.md` covering Vercel SPA hosting + FastAPI backend hosting requirements (`render.yaml` or env matrix), test `vercel build` locally, and surface any remaining auth blocker for live `vercel deploy`.
