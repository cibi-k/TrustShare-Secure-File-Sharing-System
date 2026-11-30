# TrustShare – User Workflows & Sequence Diagrams
**Infosys Springboard Internship Program**  
**Specification:** End-to-End Enterprise Collaboration Workflows

---

## 1. Authentication & Session Initialization Workflow

```mermaid
sequenceDiagram
    autonumber
    actor User as User / Client Browser
    participant FE as React Frontend (AuthContext)
    participant API as FastAPI Backend (/api/v1/auth)
    participant Sec as Security Service (Bcrypt + JWT)
    participant DB as PostgreSQL Database
    participant Mongo as MongoDB Document Store
    participant Redis as Redis Cache

    User->>FE: Enters Full Name, Email, Password, Role (User/Admin/Guest)
    FE->>API: POST /api/v1/auth/register
    API->>DB: Check if Email Exists
    DB-->>API: Not Found
    API->>Sec: Hash Password with Bcrypt (12 Rounds Salt)
    Sec-->>API: Hashed String
    API->>DB: Insert User Record (Default Quota 1 GB)
    DB-->>API: User Record Created
    API->>Mongo: Log "REGISTER" in user_activity_logs
    API-->>FE: 201 Created (User Profile DTO)

    Note over User,Redis: Login Flow
    User->>FE: Submits Email & Password
    FE->>API: POST /api/v1/auth/login
    API->>DB: Query User Record by Email
    DB-->>API: User Record + Stored Bcrypt Hash
    API->>Sec: Verify Password against Hash
    Sec-->>API: Match Confirmed
    API->>Sec: Generate HS256 JWT Access Token (24h Expiry)
    Sec-->>API: Signed JWT Token
    API->>Redis: Set user_session:{user_id} (TTL: 86400s)
    API->>DB: Insert AuditLog Record ("LOGIN")
    API->>Mongo: Log "LOGIN" in user_activity_logs
    API-->>FE: 200 OK (Token + User Object)
    FE->>FE: Save Token in localStorage & Attach to Axios Headers
    FE->>User: Redirect to Main Dashboard
```

---

## 2. Secure File Upload Workflow (Integrity + Quota Enforcement)

```mermaid
sequenceDiagram
    autonumber
    actor User as Authenticated User
    participant FE as Frontend (UploadModal)
    participant API as FastAPI Backend (/api/v1/files/upload)
    participant Auth as RBAC Middleware (require_not_guest)
    participant Storage as LocalStorageProvider
    participant DB as PostgreSQL Database
    participant Mongo as MongoDB Document Store

    User->>FE: Drags & Drops File + Selects Destination Folder
    FE->>API: POST /upload (Multipart FormData + Bearer JWT)
    API->>Auth: Validate Token & Role
    Auth-->>API: Role is Authorized (Not Guest)

    Note over API: Step 1: File Extension Security Check
    API->>API: Validate Extension against ALLOWED_EXTENSIONS
    alt Unsupported Extension (.exe, .bat, etc.)
        API->>Mongo: Log "UPLOAD_BLOCKED_UNSUPPORTED_TYPE" in security_audit_events
        API-->>FE: 400 Bad Request ("Unsupported file format")
    end

    Note over API: Step 2: Streaming Save & SHA-256 Digest
    API->>Storage: Stream File Chunks (64 KB)
    Storage->>Storage: Compute SHA-256 Hash on Stream & Check Max 50 MB
    Storage-->>API: Return (Stored UUID, Path, Size Bytes, SHA-256 Hex)

    Note over API: Step 3: Quota Verification
    API->>DB: Query User's Cumulative Storage Used
    DB-->>API: Current Usage + Quota (1 GB)
    alt Storage Used + New File Size > Quota
        API->>Storage: Rollback & Delete Uploaded Binary
        API->>Mongo: Log "UPLOAD_BLOCKED_QUOTA_EXCEEDED" in security_audit_events
        API-->>FE: 400 Bad Request ("Storage quota exceeded")
    end

    Note over API: Step 4: Duplicate Filename Conflict Resolution
    API->>DB: Check if filename exists in target folder
    DB-->>API: If exists, append version suffix e.g. "doc (1).pdf"

    Note over API: Step 5: Database Commit & Telemetry
    API->>DB: Insert File Metadata & Increment user.storage_used_bytes
    API->>DB: Insert AuditLog ("UPLOAD")
    DB-->>API: Commit Successful
    API->>Mongo: Log "UPLOAD" in file_activity_logs
    API-->>FE: 201 Created (File DTO with SHA-256)
    FE->>User: Real-time UI Update & Storage Progress Refresh
```

---

## 3. Expiring Share Link & Public Access Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Asset Owner
    actor Viewer as External Viewer
    participant FE as Frontend (ShareModal)
    participant API as FastAPI Backend (/files)
    participant DB as PostgreSQL Database
    participant Storage as Storage Provider

    Owner->>FE: Selects File -> Chooses Permission ("viewer") & Expiry (e.g. 72h)
    FE->>API: POST /api/v1/files/{file_id}/share
    API->>API: Generate Unique Cryptographic Share Token (UUID Hex)
    API->>DB: Insert FilePermission Record (token, access_level, expires_at)
    DB-->>API: Saved
    API-->>FE: 200 OK (share_token, share_url)
    FE->>Owner: Displays Copyable Link

    Note over Viewer,Storage: Public Retrieval Flow
    Viewer->>API: GET /api/v1/files/shared/{share_token}?download=true
    API->>DB: Query FilePermission by share_token
    DB-->>API: Record Found (file_id, expires_at)
    
    Note over API: Expiration Check
    alt Current Time > expires_at
        API-->>Viewer: 410 Gone ("This shared link has expired")
    else Valid & Active
        API->>DB: Fetch File Metadata
        API->>Storage: Retrieve Binary Stream from Disk
        Storage-->>API: Binary Byte Stream
        API-->>Viewer: 200 OK (Content-Disposition: attachment, File Stream)
    end
```

---

## 4. Role-Based Access Control (RBAC) Governance Matrix

```mermaid
flowchart TD
    Request["Incoming API Request"] --> JWTCheck{"Valid JWT?"}
    JWTCheck -- No --> Deny401["401 Unauthorized"]
    JWTCheck -- Yes --> RoleCheck{"Check User Role"}
    
    RoleCheck -- "Admin" --> AdminAllowed["All Operations Allowed\n(Upload, Download, Delete, View Users, Audit Logs)"]
    RoleCheck -- "User" --> UserAllowed["Standard Collaboration\n(Upload, Download, Delete Own, Share Own)"]
    RoleCheck -- "Guest" --> GuestGuard{"Operation Type"}
    
    GuestGuard -- "Read / Download / View" --> GuestAllowed["Allowed (Read-Only)"]
    GuestGuard -- "Upload / Delete / Share / Modify" --> Deny403["403 Forbidden\n(Guests have read-only access)"]
```
