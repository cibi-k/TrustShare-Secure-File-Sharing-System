# TrustShare – Database Schema Design
**Infosys Springboard Internship Program**  
**Database Architecture:** Hybrid Relational (PostgreSQL) + Document (MongoDB) + In-Memory (Redis)

---

## 1. Relational Database Schema (PostgreSQL / SQLAlchemy)

The relational schema governs structured business data with strict referential integrity, unique constraints, and foreign key cascades.

```mermaid
erDiagram
    USERS ||--o{ FOLDERS : "owns"
    USERS ||--o{ FILES : "owns"
    USERS ||--o{ FILE_PERMISSIONS : "granted"
    USERS ||--o{ AUDIT_LOGS : "triggers"
    FOLDERS ||--o{ FOLDERS : "parent_of"
    FOLDERS ||--o{ FILES : "contains"
    FILES ||--o{ FILE_PERMISSIONS : "governed_by"
    FILES ||--o{ AUDIT_LOGS : "subject_of"

    USERS {
        string(36) id PK "UUID"
        string(255) email UK "Indexed, Not Null"
        string(255) full_name "Not Null"
        string(255) hashed_password "Bcrypt Hash"
        string(50) role "Admin | User | Guest"
        bigint storage_quota_bytes "Default 1073741824 (1 GB)"
        bigint storage_used_bytes "Cumulative usage tracker"
        boolean is_active "Default True"
        datetime created_at "Server timestamp"
        datetime updated_at "Server timestamp"
    }

    FOLDERS {
        string(36) id PK "UUID"
        string(36) owner_id FK "References users.id (CASCADE)"
        string(36) parent_id FK "References folders.id (CASCADE, Nullable)"
        string(255) name "Folder name"
        string(20) color_code "Hex color e.g. #15803D"
        datetime created_at "Server timestamp"
        datetime updated_at "Server timestamp"
    }

    FILES {
        string(36) id PK "UUID"
        string(36) owner_id FK "References users.id (CASCADE)"
        string(36) folder_id FK "References folders.id (SET NULL, Nullable)"
        string(255) filename "Unique physical storage UUID filename"
        string(255) original_name "User-facing filename"
        string(500) storage_path "Physical disk path or cloud URI"
        string(100) mime_type "MIME format classification"
        bigint file_size_bytes "Asset size in bytes"
        string(64) file_hash "SHA-256 64-char hexadecimal digest"
        boolean is_encrypted "AES-256-GCM encryption flag"
        string(32) encryption_algorithm "AES-256-GCM or NONE"
        boolean is_starred "Favorite flag"
        boolean is_trashed "Soft deletion flag"
        datetime created_at "Server timestamp"
        datetime updated_at "Server timestamp"
    }

    FILE_PERMISSIONS {
        string(36) id PK "UUID"
        string(36) file_id FK "References files.id (CASCADE)"
        string(36) shared_with_user_id FK "References users.id (Nullable)"
        string(255) shared_with_email "Indexed recipient email (Nullable)"
        string(36) created_by_user_id FK "References users.id (SET NULL)"
        string(20) access_level "viewer | editor"
        string(64) share_token UK "Indexed 32-char hex token"
        datetime expires_at "Expiration timestamp (Nullable)"
        boolean is_revoked "Owner revocation flag"
        datetime created_at "Server timestamp"
    }

    REVOKED_TOKENS {
        string(64) jti PK "Revoked JWT unique ID"
        string(36) user_id "Token subject UUID"
        datetime revoked_at "Revocation timestamp"
    }

    AUDIT_LOGS {
        string(36) id PK "UUID"
        string(36) user_id FK "References users.id (SET NULL, Nullable)"
        string(36) file_id FK "References files.id (SET NULL, Nullable)"
        string(50) action "REGISTER | LOGIN | UPLOAD | DOWNLOAD | SHARE | DELETE"
        string(45) ip_address "Client IP address"
        string(255) user_agent "Client browser / device"
        string(500) details "Human-readable context"
        datetime created_at "Server timestamp"
    }
```

---

## 2. Document Database Schema (MongoDB)

MongoDB acts as the decoupled high-throughput document repository for comprehensive auditing and telemetry.

### 2.1 Collection: `user_activity_logs`
Stores authentication, registration, logout, and user profile events:
```json
{
  "_id": "ObjectId('655c1b2c4f1a2b3c4d5e6f70')",
  "user_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "email": "alex.intern@trustshare.io",
  "action": "LOGIN",
  "ip_address": "127.0.0.1",
  "user_agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)...",
  "role": "User",
  "created_at_utc": "2026-11-30T15:00:00Z"
}
```

### 2.2 Collection: `file_activity_logs`
Stores file lifecycle telemetry (upload, download, rename, share, delete):
```json
{
  "_id": "ObjectId('655c1b2c4f1a2b3c4d5e6f71')",
  "action": "UPLOAD",
  "file_id": "c4d5e6f7-1a2b-3c4d-5e6f-7a8b9c0d1e2f",
  "owner_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "filename": "q3_report.pdf",
  "size_bytes": 1048576,
  "file_hash_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "mime_type": "application/pdf",
  "folder_id": "a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d",
  "created_at_utc": "2026-11-30T15:02:30Z"
}
```

### 2.3 Collection: `security_audit_events`
Stores security-sensitive operational anomalies:
```json
{
  "_id": "ObjectId('655c1b2c4f1a2b3c4d5e6f72')",
  "action": "UPLOAD_BLOCKED_UNSUPPORTED_TYPE",
  "user_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "filename": "payload.exe",
  "extension": ".exe",
  "created_at_utc": "2026-11-30T15:05:00Z"
}
```

---

## 3. In-Memory Schema (Redis)

Redis manages ephemeral tokens, active sessions, and analytical caching.

| Key Pattern | Data Type | TTL | Purpose |
|---|---|---|---|
| `user_session:{user_id}` | String (Email/JSON) | 86,400s (24h) | Fast session validity lookup and logout invalidation. |
| `file_downloads:{file_id}` | Integer Counter | None / 30 Days | High-speed download hit counter without database query overhead. |
| `quota_cache:{user_id}` | Hash (used, quota) | 300s (5m) | Micro-caching user storage usage to reduce SQL load during bursts. |
| `dashboard_stats:{user_id}` | JSON String | 60s (1m) | Cached dashboard storage, category, and recent file analytics invalidated on upload/delete. |

### Schema Additions (Milestone 2 & Milestone 3)
- **`files.storage_provider VARCHAR(32) NOT NULL DEFAULT 'local'`:** Tracks whether each object resides in `local` (`backend/storage_root/`) or `s3` (AWS S3 private bucket), ensuring hybrid per-file routing without breaking existing local files.
- **`audit_logs` M3 Extensions & Indexes:** Additive columns `username` (`VARCHAR(255)`), `activity_category` (`VARCHAR(32)`), `resource` (`VARCHAR(255)`), and `status` (`VARCHAR(20)`) with indexes on `created_at`, `user_id`, `action`, and `status`.
- **`notifications` Table (Task III):** Stores recipient-scoped alerts (`id`, `recipient_user_id` FK -> `users.id`, `notification_type`, `severity`, `title`, `description`, `resource`, `is_read`, `read_at`, `is_admin_alert`, `delivery_channel`, `delivery_status`, `created_at`). Includes deduplicated `SHARE_EXPIRING` 24-hour reminders and `ACCOUNT_ACTIVITY` credential alerts.
- **`security_events` Table (Task VI):** Stores deduplicated rolling-window suspicious activity alerts (`id`, `event_type`, `severity`, `user_id` FK -> `users.id`, `username`, `ip_address`, `resource`, `description`, `detection_reason`, `dedup_key`, `occurrence_count`, `status`, `notification_dispatched`, `detected_at`, `last_seen_at`).
