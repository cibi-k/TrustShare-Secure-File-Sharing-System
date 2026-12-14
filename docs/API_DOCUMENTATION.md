# TrustShare – RESTful API Documentation
**Infosys Springboard Internship Program**  
**API Version:** `v1`  
**Base URL:** `http://localhost:8000/api/v1`  
**Authentication:** HTTP Bearer Token (`Authorization: Bearer <JWT_ACCESS_TOKEN>`)  
**Interactive Swagger UI:** `http://localhost:8000/docs`  
**ReDoc Documentation:** `http://localhost:8000/redoc`  

---

## 1. Authentication Endpoints (`/api/v1/auth`)

### 1.1 Register User
* **Method:** `POST /api/v1/auth/register`
* **Access:** Public
* **Request Body:**
```json
{
  "full_name": "Alex Morgan",
  "email": "alex.intern@trustshare.io",
  "password": "SecurePassword123!",
  "role": "User"
}
```
* **Response (201 Created):**
```json
{
  "id": "e4d76508-3a1b-4c2d-9e5f-1a2b3c4d5e6f",
  "email": "alex.intern@trustshare.io",
  "full_name": "Alex Morgan",
  "role": "User",
  "storage_quota_bytes": 1073741824,
  "storage_used_bytes": 0,
  "is_active": true,
  "created_at": "2026-11-30T15:00:00Z",
  "updated_at": "2026-11-30T15:00:00Z"
}
```

### 1.2 User Login
* **Method:** `POST /api/v1/auth/login`
* **Access:** Public
* **Request Body:**
```json
{
  "email": "alex.intern@trustshare.io",
  "password": "SecurePassword123!"
}
```
* **Response (200 OK):**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "user": {
    "id": "e4d76508-3a1b-4c2d-9e5f-1a2b3c4d5e6f",
    "email": "alex.intern@trustshare.io",
    "full_name": "Alex Morgan",
    "role": "User",
    "storage_quota_bytes": 1073741824,
    "storage_used_bytes": 0,
    "is_active": true
  }
}
```

### 1.3 Get Current User Profile
* **Method:** `GET /api/v1/auth/me`
* **Access:** Authenticated (Bearer Token)
* **Response (200 OK):** Current user object with active storage usage.

### 1.4 User Logout
* **Method:** `POST /api/v1/auth/logout`
* **Access:** Authenticated
* **Behavior:** Persists JWT `jti` into `revoked_tokens` + Redis revocation cache so the token cannot be reused.
* **Response (200 OK):** `{"message": "Logged out successfully"}`

### 1.5 List All Users (Admin Governance)
* **Method:** `GET /api/v1/auth/users`
* **Access:** Admin Role Only (`require_admin`)
* **Response (200 OK):** Array of all registered user entities.

### 1.6 Toggle User Account Status (Admin Governance)
* **Method:** `PATCH /api/v1/auth/users/{user_id}/status`
* **Access:** Admin Role Only (`require_admin`)
* **Request Body:** `{"is_active": false}`
* **Behavior:** Activates or deactivates non-self accounts and logs `USER_STATUS_CHANGE`.

### 1.7 Query System Audit Logs (Admin Governance)
* **Method:** `GET /api/v1/auth/audit-logs?action=&limit=50`
* **Access:** Admin Role Only (`require_admin`)
* **Response (200 OK):** Audit trail events joined with user email/name.

---

## 2. File Management Endpoints (`/api/v1/files`)

### 2.1 Secure File Upload
* **Method:** `POST /api/v1/files/upload`
* **Access:** Authenticated (Restricted for Guests)
* **Content-Type:** `multipart/form-data`
* **Form Parameters:**
  - `file`: Binary file stream (Max: 50 MB, allowed formats).
  - `folder_id` *(Optional)*: Target folder UUID.
* **Response (201 Created):**
```json
{
  "id": "f8837af7-61f7-70c2-9a3b-2c4d5e6f7a8b",
  "owner_id": "e4d76508-3a1b-4c2d-9e5f-1a2b3c4d5e6f",
  "folder_id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
  "filename": "70c24cb1075b4e47a2dbdc74775aea15.txt",
  "original_name": "milestone1_spec.txt",
  "mime_type": "text/plain",
  "file_size_bytes": 93,
  "file_hash": "2efb967b10241da2d123456789abcdef0123456789abcdef0123456789abcdef",
  "is_starred": false,
  "is_trashed": false,
  "created_at": "2026-11-30T15:02:30Z",
  "updated_at": "2026-11-30T15:02:30Z"
}
```

### 2.2 List Files
* **Method:** `GET /api/v1/files/`
* **Access:** Authenticated
* **Query Parameters:**
  - `folder_id` *(string, optional)*: Filter by folder UUID or `"root"`.
  - `category` *(string, optional)*: `"documents"`, `"images"`, `"media"`, `"archives"`, `"code"`.
  - `search` *(string, optional)*: Search substring against file names.
  - `is_starred` *(boolean, optional)*: Filter starred assets.
  - `is_trashed` *(boolean, optional, default: false)*: Trash bin toggle.

### 2.3 Download Authentic File
* **Method:** `GET /api/v1/files/{file_id}/download`
* **Access:** Authenticated
* **Response (200 OK):** Binary file stream with `Content-Disposition: attachment; filename="<original_name>"`.

### 2.4 Update File Metadata
* **Method:** `PATCH /api/v1/files/{file_id}`
* **Access:** Authenticated (Restricted for Guests)
* **Request Body:**
```json
{
  "original_name": "renamed_report.pdf",
  "folder_id": "target_folder_uuid",
  "is_starred": true,
  "is_trashed": false
}
```

### 2.5 Delete File
* **Method:** `DELETE /api/v1/files/{file_id}?permanent=false`
* **Access:** Authenticated (Restricted for Guests)
* **Query Parameter:** `permanent` (boolean)
  - `false`: Moves file to trash.
  - `true`: Permanently removes physical file from disk and decrements storage quota.

### 2.6 Generate Expiring Share Link / User Share
* **Method:** `POST /api/v1/files/{file_id}/share`
* **Access:** Authenticated Owner (Restricted for Guests)
* **Request Body:**
```json
{
  "access_level": "viewer",
  "expires_in_hours": 72,
  "shared_with_email": "teammate@trustshare.io"
}
```
* **Response (200 OK):** Returns `permission_id`, `share_token`, `share_url`, `shared_with_email`, `access_level`, `expires_at`, `is_revoked`, and `file`.

### 2.7 Public Shared File Access
* **Method:** `GET /api/v1/files/shared/{share_token}?download=false`
* **Access:** Public (Governed by Share Token, Revocation & Expiration)
* **Query Parameter:** `download=true` decrypts AES-256-GCM content on the fly and streams authentic bytes; `download=false` returns preview metadata including encryption & SHA-256 hash.

### 2.8 Verify File Encryption & SHA-256 Integrity
* **Method:** `POST /api/v1/files/{file_id}/verify`
* **Access:** Authenticated Owner or Authorized Recipient
* **Response (200 OK):** Decrypts stored payload, verifies GCM auth tag + SHA-256 match, logs `INTEGRITY_VERIFY`, and returns verification proof.

### 2.9 Shared with Me / Manage & Revoke Shares
* `GET /api/v1/files/shared-with-me` — Lists active, non-revoked, non-expired files shared with current user's account.
* `GET /api/v1/files/{file_id}/shares` — Lists share permissions for an owned file.
* `PATCH /api/v1/files/{file_id}/shares/{permission_id}` — Updates share permission level (`viewer` | `editor`) or expiry and records `PERMISSION_UPDATED` + recipient notification.
* `DELETE /api/v1/files/shares/{permission_id}` — Immediately revokes an active share link (`410 Gone` for subsequent recipients).

### 2.10 Generate AWS S3 Presigned Download URL
* **Method:** `GET /api/v1/files/{file_id}/presigned-url?expires_in_seconds=300`
* **Access:** Authenticated Owner or Authorized Recipient
* **Behavior:** Returns a short-lived SigV4 private AWS S3 download URL for objects stored with `storage_provider="s3"` (returns `400 Bad Request` for locally stored files, directing callers to `/download`).

### 2.11 Inline Safe File Preview
* **Method:** `GET /api/v1/files/{file_id}/preview`
* **Access:** Authenticated Owner or Authorized Recipient
* **Behavior:** Decrypts payload cleanly, verifies SHA-256 checksum, logs `FILE_ACCESSED`, and streams inline (`X-Content-Type-Options: nosniff`). SVG/HTML/JS types are normalized to `text/plain; charset=utf-8` to neutralize active browser scripts.

### 2.12 Profile & Credential Rotation (`/api/v1/auth`)
* `PATCH /api/v1/auth/me` — Updates display name (`User` / `Admin`) and logs `ACCOUNT_ACTIVITY`.
* `POST /api/v1/auth/change-password` — Validates current password hash, rotates bcrypt hash without logging secrets, logs `ACCOUNT_ACTIVITY`, and dispatches user notification.

---

## 3. Folder Management Endpoints (`/api/v1/folders`)

* `GET /api/v1/folders/` — Retrieve all folders owned by current user with file counts.
* `POST /api/v1/folders/` — Create new folder with name and color tag.
* `DELETE /api/v1/folders/{folder_id}` — Delete folder (files moved to root safely).

---

## 4. Analytical Dashboard & Health Endpoints

### 4.1 Dashboard Analytics
* **Method:** `GET /api/v1/dashboard/stats`
* **Access:** Authenticated
* **Response (200 OK):** Aggregated metrics including:
  - User details & role
  - Storage used, quota, and utilized percentage
  - Categorized counts (documents, images, media, archives, code)
  - 6 most recent files
  - 8 most recent audit log entries
  - Database connectivity snapshot (PostgreSQL, MongoDB, Redis)

### 4.2 Multi-Database & Storage System Health Check
* **Method:** `GET /api/v1/health/databases`
* **Access:** Public
* **Response (200 OK):** Live status of PostgreSQL, MongoDB, Redis connections, AES-256-GCM encryption readiness, and `storage` tier (`local` vault + AWS S3 `configured`/`status`).

### 4.3 MongoDB Audit Stream (Admin Only)
* **Method:** `GET /api/v1/auth/audit-logs/mongodb?collection=security_audit_events&limit=50`
* **Access:** Authenticated `Admin`
* **Response (200 OK):** Queries MongoDB collections (`security_audit_events`, `file_activity_logs`, `user_activity_logs`) when connected, or returns `status: "disconnected"` gracefully when local daemon is offline.

---

## 5. Activity Monitoring & Immutable Audit Logs (`/api/v1/activities`, `/api/v1/audit-logs`)

* `GET /api/v1/activities/` — Returns paginated user activity (`scope=mine` default) or Admin-only system-wide view (`scope=all`), with `search`, `activity_type`, `category`, `status`, `date_from`, `date_to`, and summary metrics. Enforces strict IDOR guards (`403 Forbidden`).
* `GET /api/v1/audit-logs/` — **Admin-only** paginated audit log endpoint filtering by `event_type`, `status`, `user_id`, `search`, `date_from`, `date_to`.
* `DELETE` / `PATCH` / `PUT /api/v1/audit-logs/{id}` & `/api/v1/activities/{id}` — Blocked (`403 Forbidden`) with `UNAUTHORIZED_ACCESS` audit logging.

---

## 6. Notifications & Security Alerts (`/api/v1/notifications`)

* `GET /api/v1/notifications/` — Lists recipient-scoped paginated notifications (`unread_only`, `notification_type`, `severity`, `search`).
* `GET /api/v1/notifications/unread-count` — Lightweight unread count badge endpoint.
* `PATCH /api/v1/notifications/{notification_id}/read` — Marks notification read (recipient isolation enforced; cross-user returns `403`).
* `PATCH /api/v1/notifications/read-all` — Marks all unread notifications read for current user.
* `GET /api/v1/notifications/admin/security` — **Admin-only** system security alerts & critical notification stream.
* `GET /api/v1/notifications/delivery-status` — Reports real runtime channel configuration (`in_app`: `ACTIVE`, `email`: `NOT_CONFIGURED`).

---

## 7. File Activity & Security Reports (`/api/v1/reports`) — Admin Only

* `GET /api/v1/reports/file-activity` & `GET /api/v1/reports/file-activity/export` — File operation totals, date series, user breakdown, top users, paginated operations (`search`, `page`, `page_size`), and genuine `text/csv` download (`date_from`, `date_to`, `user_id`, `event_type`).
* `GET /api/v1/reports/security` & `GET /api/v1/reports/security/export` — Login successes/failures, unauthorized attempts, permission changes, revocations, suspicious event severities, timeline series, paginated detections (`search`, `page`, `page_size`), and genuine `text/csv` download.

---

## 8. Storage Analytics (`/api/v1/analytics`) — Admin Only

* `GET /api/v1/analytics/storage` — Returns PostgreSQL metadata quota/category/user/largest-file/trend analytics (`database_estimated_summary`) distinctly separated from live AWS S3 bucket object/byte measurements (`aws_s3_info`).

---

## 9. Suspicious Activity Detection (`/api/v1/security`) — Admin Only

* `GET /api/v1/security/events` — Lists detected suspicious activity records (`severity`, `event_type`, `status`, `search`, paginated + severity counts).
* `GET /api/v1/security/thresholds` — Displays active configurable rolling-window thresholds.
* `POST /api/v1/security/evaluate` — Runs an on-demand rolling-window scan across `audit_logs`.
* `PATCH /api/v1/security/events/{event_id}/status` — Updates event status (`OPEN` | `ACKNOWLEDGED` | `RESOLVED`).
