# TrustShare – Complete Milestone 3 Implementation Report

**Program:** Infosys Springboard Internship Program  
**Project:** TrustShare – Secure File-Sharing System  
**Branch:** `Cibi-K`  
**Status:** Milestone 3 Complete (Tasks I – VI Implemented & Verified on Live PostgreSQL 17 + AWS S3)  
**Scope Note:** Milestone 4 (performance benchmarking, Docker/cloud deployment hardening) has not been started.

---

## 1. Executive Summary of All Six Milestone 3 Tasks

| Task | Scope | Backend Implementation | Frontend View |
| :--- | :--- | :--- | :--- |
| **(i) Activity Monitoring System** | Track logins, failed logins, logouts, uploads, downloads, file access, deletes, shares, permission updates, revocations, admin actions & unauthorized access with IDOR isolation | `audit_service.py`, `GET /api/v1/activities/` (`activities.py`) | `ActivityMonitoringView.jsx` (**Activity Monitor**) |
| **(ii) Audit Logging Workflows** | Auto-record 10 canonical immutable security events cleanly in PostgreSQL `audit_logs` without leaking sensitive secrets or duplicating rows | `audit_service.py`, `GET /api/v1/audit-logs/` + `403` immutability guards (`audit_logs.py`) | `AuditLogsView.jsx` (**Audit Logs**, Admin-only) |
| **(iii) Notification & Security Alert System** | In-app notifications for file shares, invitations, permission updates, revocations, uploads, account changes, suspicious logins & admin alerts | `Notification` model, `notification_service.py`, `/api/v1/notifications/*` (`notifications.py`) | Navbar Bell Dropdown + `NotificationsView.jsx` (**Notifications**) |
| **(iv) File Activity & Security Reports** | Aggregated date/user/event-filtered reports from live PostgreSQL records with genuine CSV downloads | `report_service.py`, `/api/v1/reports/file-activity*` & `/api/v1/reports/security*` (`reports.py`) | `ReportsView.jsx` (**Reports**, Admin-only) |
| **(v) Storage Analytics & Usage Dashboard** | Capacity, quota utilization, category & user breakdowns, largest files, upload/download trends + live AWS S3 bucket object/byte scan | `analytics_service.py`, `GET /api/v1/analytics/storage` (`analytics.py`) | `StorageAnalyticsView.jsx` (**Storage Analytics**, Admin-only) |
| **(vi) Suspicious Activity Detection** | Rolling-window detection (failed logins, IP brute-force, unauthorized file access, invalid share probing, download burst, permission churn, multi-IP access) with `LOW`/`MEDIUM`/`HIGH`/`CRITICAL` severity, window deduplication & notification integration | `SecurityEvent` model, `detection_service.py`, `/api/v1/security/*` (`security.py`) | `SecurityMonitoringView.jsx` (**Security Monitoring**, Admin-only) |

---

## 2. Database Schema Extensions (`trustshare_db`)

Preserved all existing Milestone 1 & 2 PostgreSQL data cleanly (`users`, `folders`, `files`, `file_permissions`, `revoked_tokens`, `audit_logs`):
- **`audit_logs` additive columns & indexes:** `username`, `activity_category`, `resource`, `status`, plus indexes on `created_at`, `user_id`, `action`, `status`.
- **`notifications` table:** `id`, `recipient_user_id` (FK `users.id`), `notification_type`, `severity`, `title`, `description`, `resource`, `is_read`, `read_at`, `is_admin_alert`, `created_at`.
- **`security_events` table:** `id`, `event_type`, `severity`, `user_id` (FK `users.id`), `username`, `ip_address`, `resource`, `description`, `detection_reason`, `dedup_key`, `occurrence_count`, `status` (`OPEN` | `ACKNOWLEDGED` | `RESOLVED`), `notification_dispatched`, `detected_at`, `last_seen_at`.

---

## 3. Security & Privacy Guarantees

- **Strict RBAC & IDOR Protection:** Normal `User` and `Guest` accounts receive `403 Forbidden` when requesting `scope=all` or another user's `user_id` on `/api/v1/activities/`, other users' `/notifications/{id}/read`, or any `/audit-logs`, `/reports/*`, `/analytics/*`, or `/security/*` endpoint.
- **No Credential / Data Exposure:** `sanitize_text()` strips JWT tokens, `AKIA...` access keys, and `password=`/`secret=` fields before database persistence. `analytics_service` never exposes AWS keys or secret credentials.
- **Distinguishing PostgreSQL Estimates vs Live AWS S3:** `/api/v1/analytics/storage` explicitly labels `database_estimated_summary` (`source: "postgresql_metadata_estimate"`) separately from `aws_s3_info` (`source: "aws_s3_live_bucket_scan"`, reporting real encrypted S3 object count and bytes from `trustshare-cibi-k-2026-files`).
- **Immutability & Alert Deduplication:** Modification/deletion of `audit_logs` or `activities` returns `403 Forbidden` and logs `UNAUTHORIZED_ACCESS`. Repeated anomalies within `SUSPICIOUS_WINDOW_SECONDS` (`300s` default) increment `occurrence_count` on the existing `SecurityEvent` instead of generating duplicate alerts.

---

## 4. Verification Summary

- `test_e2e.py` (Live PostgreSQL 17 + AWS S3): **16 / 16 PASS**
- `test_milestone2.py` (Live Uvicorn + PostgreSQL 17 + AWS S3): **12 / 12 PASS**
- `test_milestone3_task1_task2.py` (Live PostgreSQL 17 + AWS S3): **PASS** (all Task 1 & Task 2 checks)
- `test_milestone3_tasks3_to_6.py` (Live PostgreSQL 17 + AWS S3): **PASS** (all Tasks III, IV, V & VI checks)
- `test_phase1_phase2.py`: **5 Live AWS S3/PostgreSQL PASS + 3 Mock Unit Checks (Mongo/Redis/Stubber) PASS**
- Frontend `npm run build` (`vite build`): **PASS** (`1665` modules, `9.48s`, `0` errors)
- Interactive Chrome UI Verification: **PASS** across Landing, Auth, Overview, My Files, Activity, Notifications, Audit Logs, Reports, Analytics, Security Center, and Settings (`0` console errors, `0` warnings, `42/42` HTTP checks OK, zero mobile/desktop horizontal overflow)

---

## 5. Known Limitations
- **MongoDB (`27017`) & Redis (`6379`):** Local daemons are offline on Windows (WSL2 not installed; Docker Desktop engine stopped). All Milestone 3 services operate authentically on PostgreSQL 17 (`trustshare_db`) with `/api/v1/health/databases` reporting MongoDB and Redis accurately as `disconnected`.
- **Email/SMS Delivery:** Only in-app PostgreSQL notifications are implemented; external email/SMS providers are not configured.
