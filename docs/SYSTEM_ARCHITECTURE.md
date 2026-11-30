# TrustShare – System Architecture
**Infosys Springboard Internship Program**  
**Project:** TrustShare – Secure File-Sharing System  
**Milestone:** Milestone 1 (Initialization, Core Architecture & Secure Storage Engine)  

---

## 1. Architectural Philosophy & Overview

**TrustShare** is an enterprise-grade digital collaboration platform designed with a **Decoupled 3-Tier Architecture**. The architecture emphasizes defense-in-depth security, strict role governance, modular storage abstraction, and high-performance asynchronous request handling.

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Presentation Layer (Frontend)"]
        UI["React 18 SPA (Vite + Tailwind CSS)"]
        State["Auth Context & Local Storage JWT"]
        AxiosClient["Axios HTTP Client + Auth Interceptors"]
        UI --> State
        State --> AxiosClient
    end

    subgraph GatewayLayer ["2. Application & API Layer (FastAPI)"]
        FastAPI["FastAPI Application Server (Python 3.12)"]
        CORSMw["CORS & Request Security Middleware"]
        RBACGuard["RBAC & JWT Authentication Guard"]
        APIRouter["API v1 Routers (/auth, /files, /folders, /dashboard, /health)"]
        
        AxiosClient -->|"HTTPS / REST (Bearer JWT)"| CORSMw
        CORSMw --> RBACGuard
        RBACGuard --> APIRouter
    end

    subgraph ServiceLayer ["3. Business Logic & Modular Abstraction"]
        AuthSvc["Auth & Security Service (Bcrypt + JWT)"]
        FileSvc["File & Hierarchy Management Service"]
        StorageEngine["Modular Storage Provider (Local Disk / S3 Ready)"]
        
        APIRouter --> AuthSvc
        APIRouter --> FileSvc
        FileSvc --> StorageEngine
    end

    subgraph PersistenceLayer ["4. Multi-Tier Persistence & Caching"]
        PostgresDB[("PostgreSQL / Relational DB\n(Users, Folders, Files, Permissions)")]
        MongoDB[("MongoDB Document Store\n(User/File Activity Logs & Security Audits)")]
        RedisCache[("Redis In-Memory Cache\n(Sessions & Download Throttling)")]
        DiskStorage[("Physical File Volume\n(UUID Encrypted Asset Directory)")]
        
        FileSvc -->|"SQLAlchemy ORM"| PostgresDB
        FileSvc -.->|"Async Document Log"| MongoDB
        AuthSvc -.->|"Session & Cache"| RedisCache
        StorageEngine -->|"SHA-256 Stream"| DiskStorage
    end
```

---

## 2. Layer-by-Layer Architectural Decomposition

### 2.1 Presentation Tier (Frontend)
- **Framework:** React 18 Single Page Application (SPA) bundled with Vite for ultra-fast Hot Module Replacement (HMR) and optimized static production builds.
- **Design System:** Tailwind CSS customized with the TrustShare official palette:
  - **Dark Green (`#166534`):** High-emphasis headers, active brand indicators, sidebar.
  - **Primary Green (`#15803D`):** Primary action buttons, progress indicators, active controls.
  - **Light Green (`#DCFCE7`):** Accent badges, subtle card highlights, status pills.
  - **Clean White (`#FFFFFF`):** High-contrast, clean SaaS background.
- **Client State & Security:** JWT tokens are maintained in client local storage with automatic Axios interceptors injecting `Authorization: Bearer <token>` into outbound requests. Automatic 401 interception flushes invalid sessions.

### 2.2 Application Tier (FastAPI Backend)
- **Framework:** Python 3.12 with FastAPI for native asynchronous request handling, OpenAPI auto-documentation (`/docs`), and dependency injection.
- **Input Validation:** Strict Pydantic v2 data models for all inbound and outbound DTOs, preventing injection and malformed payloads.
- **Role-Based Access Control (RBAC):** Route-level dependency guards (`get_current_user`, `require_admin`, `require_not_guest`) enforcing authorization before controller logic executes.

### 2.3 Modular Storage Provider Pattern
TrustShare implements the **Strategy Pattern** for physical storage via an abstract base class (`StorageProvider`):
- **`LocalStorageProvider`:** Implemented for Milestone 1 development and offline evaluations. Stores binary assets in a dedicated `storage_root/` folder mapped to unique UUID filenames to prevent path traversal and name collision attacks.
- **Cloud Provider Extensibility:** In future milestones, an `S3StorageProvider` or `AzureBlobStorageProvider` can be plugged in by updating the environment configuration without altering controller or ORM code.
- **Integrity Verification:** Every upload streams chunks directly through a `hashlib.sha256()` hasher to compute a 64-character hexadecimal digest recorded in the database.

---

## 3. Multi-Database Architecture

| Database Engine | Primary Responsibility | Justification |
|---|---|---|
| **PostgreSQL (SQLAlchemy)** | Relational entities: Users, Roles, Folders, File Metadata, File Permissions, Audit History. | Strong ACID compliance, foreign key constraints, cascading deletions. |
| **MongoDB (PyMongo)** | High-throughput structured document logs: `user_activity_logs`, `file_activity_logs`, `security_audit_events`. | Flexible schema for diverse event telemetry, time-series analysis, and decoupled auditing. |
| **Redis (redis-py)** | Ephemeral cache, token session tracking, rate-limiting counters. | Sub-millisecond in-memory response times, automatic TTL key expiration. |

---

## 4. Security Architecture

1. **Password Hashing:** Passlib with `bcrypt` (12 rounds of salt). Plaintext passwords never enter the persistence layer.
2. **Stateless JWT Authorization:** Tokens signed using HS256 with user ID subject claims and explicit expiration timestamps.
3. **Defense Against Traversal Attacks:** Physical filenames are generated as UUID hex strings (`uuid4().hex + ext`). Original user filenames are stored only as metadata.
4. **File Type Allowlist:** Inbound uploads are checked against an allowlist of 30+ enterprise document, image, media, archive, and code extensions. Executables (`.exe`, `.bat`, `.cmd`, `.sh`) are blocked.
5. **Storage Quota Enforcement:** Before saving, user quotas (1 GB default) are checked against cumulative storage used, preventing server disk exhaustion.
