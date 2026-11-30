# TrustShare – Secure File-Sharing System
### Infosys Springboard Internship Program – Milestone 1 Deliverable

[![FastAPI](https://img.shields.io/badge/FastAPI-0.115.0-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18.3.1-61DAFB.svg?logo=react&logoColor=black)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4.14-38B2AC.svg?logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791.svg?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-7.0-47A248.svg?logo=mongodb&logoColor=white)](https://www.mongodb.com)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D.svg?logo=redis&logoColor=white)](https://redis.io)

**TrustShare** is a professional secure file-sharing and digital collaboration platform engineered for enterprise workflows as part of the **Infosys Springboard Internship Program**. It provides authenticated users with the ability to upload, organize into folder hierarchies, securely share, inspect cryptographic integrity (SHA-256), and monitor storage quotas under strict Role-Based Access Control (`Admin`, `User`, `Guest`).

---

## 1. Documentation Index

Comprehensive engineering documents are located in the [`docs/`](./docs) directory:

- 📐 [**System Architecture Document**](./docs/SYSTEM_ARCHITECTURE.md) — 3-Tier decoupled model, layer responsibilities, security architecture.
- 🗄️ [**Database Schema Design**](./docs/DATABASE_SCHEMA.md) — PostgreSQL ER diagram, MongoDB document collections, Redis key-value schemas.
- 🔄 [**User Workflows & Sequence Diagrams**](./docs/USER_WORKFLOWS.md) — Detailed Mermaid sequence flows for Auth, Upload, Share, and RBAC.
- 📡 [**RESTful API Documentation**](./docs/API_DOCUMENTATION.md) — Full endpoint specifications, request/response models, and status codes.
- 🎨 [**UI Wireframes & Design System**](./docs/UI_WIREFRAMES.md) — Color tokens, layout architecture, and wireframes for all 8 screens.
- 📋 [**Milestone 1 Task Status Matrix**](./docs/MILESTONE1_STATUS.md) — Task-by-task implementation, testing, and sign-off tracking.
- 🏆 [**Milestone 1 Final Completion Report**](./docs/MILESTONE1_FINAL_REPORT.md) — Evaluation summary, evidence for all 8 tasks, and demo guide.

---

## 2. System Architecture

TrustShare employs a decoupled 3-tier architecture with hybrid persistence:

```
+--------------------------------------------------------------------------+
|                        1. Presentation Layer (React 18)                  |
|      - Vite + React SPA with Tailwind CSS Theme (#166534, #15803D)       |
|      - Axios HTTP client with automatic JWT Bearer token interceptors    |
+--------------------------------------------------------------------------+
                                     | HTTPS / REST
                                     v
+--------------------------------------------------------------------------+
|                        2. Application Tier (FastAPI)                     |
|      - Passlib + Bcrypt (12-round salted password hashing)               |
|      - Python-Jose stateless JWT token authentication                    |
|      - Role-Based Access Control (RBAC: Admin, User, Guest)              |
|      - Modular StorageProvider Interface (LocalStorageProvider -> S3)    |
|      - Streaming SHA-256 integrity digest computation                    |
|      - Auto-generated OpenAPI (Swagger) documentation (/docs)            |
+--------------------------------------------------------------------------+
                                     |
           +-------------------------+-------------------------+
           |                         |                         |
           v                         v                         v
+-----------------------+ +-----------------------+ +-----------------------+
|  PostgreSQL Database  | |  MongoDB Document DB  | |      Redis Cache      |
|  - Users & Roles      | |  - user_activity_logs | |  - Active Sessions    |
|  - Folders & Files    | |  - file_activity_logs | |  - Cache Keys         |
|  - Share Permissions  | |  - security_audits    | |  - Download Counters  |
+-----------------------+ +-----------------------+ +-----------------------+
```

---

## 3. Technology Stack

* **Frontend:** React 18, Vite, Tailwind CSS, Lucide Icons, Axios.
* **Backend:** Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, Python-Jose, Passlib (Bcrypt).
* **Databases:**
  * **PostgreSQL:** Relational core for users, files, folders, permissions, and storage quotas (SQLite zero-dependency fallback for offline local testing).
  * **MongoDB:** Document store for high-throughput activity logs and security audit telemetry.
  * **Redis:** In-memory store for session tracking, TTL token invalidation, and download throttling.
* **Storage Engine:** Modular `StorageProvider` abstraction (`LocalStorageProvider` $\rightarrow$ AWS S3 / Azure ready).
* **DevOps:** Docker, Docker Compose, Git.

---

## 4. Milestone 1 Implemented Screens & Features

1. **Authentication & Identity:**
   * Registration with password validation and role selection (`User`, `Admin`, `Guest`).
   * Secure Login issuing signed JWT tokens with 24-hour expiration.
   * Profile hydration via `/api/v1/auth/me`.
   * Admin-only user governance listing via `/api/v1/auth/users`.
2. **Main Dashboard:**
   * Welcome banner and active role pill.
   * Real-time Multi-Database Status widget (PostgreSQL, MongoDB, Redis).
   * Storage capacity gauge (Bytes used vs. 1 GB Quota).
   * Metric cards: Total Files, Storage Capacity, Security Engine, Storage Provider.
   * Interactive File Categories grid (`Documents`, `Images`, `Media`, `Archives`, `Code`) with one-click filtering.
   * Recent Files table with action triggers.
   * Live Security Audit Trail feed.
3. **File Management:**
   * File upload with drag-and-drop zone and simulated streaming progress.
   * Streaming SHA-256 cryptographic integrity hash calculation during upload.
   * File format security allowlist (30+ formats, executable files blocked).
   * Duplicate filename resolution in the same folder (`file (1).ext`).
   * Folder hierarchy creation with custom color accent tags.
   * Real browser binary file downloading.
   * Star/unstar toggle and soft/permanent trash bin deletion.
4. **File Sharing & Integrity Inspector:**
   * Secure shareable link generation with expiring tokens (24h to 30 days).
   * Public asset inspection endpoint (`/api/v1/files/shared/{token}`).
   * File details drawer displaying complete SHA-256 checksum with one-click copy.

---

## 5. How to Run Locally

### Option A: Local Development Server

#### Step 1: Start the Backend Server
```bash
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
* **API Health Check:** `http://127.0.0.1:8000/`
* **Multi-Database Health:** `http://127.0.0.1:8000/api/v1/health/databases`
* **Interactive Swagger UI:** `http://127.0.0.1:8000/docs`

#### Step 2: Start the Frontend Application
```bash
cd ../frontend
npm run dev
```
* **Frontend Web App:** `http://localhost:5173/`

#### Step 3: Run the Automated Verification Suite
```bash
cd ../backend
python -u test_e2e.py
```

### Option B: Docker Compose Multi-Container Stack

To spin up the entire application along with PostgreSQL, MongoDB, and Redis in isolated containers:

```bash
docker-compose up -d
```
* **Frontend UI:** `http://localhost`
* **Backend API:** `http://localhost:8000/docs`

---

## 6. Automated QA Test Suite Results

The comprehensive test suite in `backend/test_e2e.py` verifies all 16 core specifications:

```
==================================================================
TrustShare Milestone 1 – Complete Comprehensive QA & Verification
==================================================================
✔ [1/16] Database Tier Status: Relational=SQLITE (Connected), MongoDB=disconnected, Redis=disconnected
✔ [2/16] Bcrypt Password Hashing with Salt Verification Passed
✔ [3/16] JWT Token Cryptographic Encoding & Sub-claim Passed
✔ [4/16] Standard User Created: Alex Morgan (User)
✔ [5/16] Admin User Registered: Admin Security Lead (Role: Admin)
✔ [6/16] Guest User Registered with Restricted Permissions: Guest Auditor
✔ [7/16] Authentication Credential Validation Passed
✔ [8/16] Redis Session Lifecycle & Invalidation Handler Verified
✔ [9/16] Folder Hierarchy Created: 'Confidential Reports'
✔ [10/16] Duplicate Filename Conflict Resolution Passed: 'q3_report.pdf' -> 'q3_report (1).pdf'
✔ [11/16] File Upload & Streaming SHA-256 Digest Passed: f8837af761f770c2... (93 bytes)
✔ [12/16] Binary Disk Stream & Bit-by-Bit Exact Match Verified
✔ [13/16] File Type Security Validation Policy Verified (Executable extensions blocked)
✔ [14/16] Analytical Dashboard Aggregation & Storage Tracking Passed
✔ [15/16] Expiring Share Link Token Generation Passed (Token: 3667508fa1964da9...)
✔ [16/16] MongoDB Event Logging Dispatch Handler Verified (Safe fallback operational)

==================================================================
ALL 16/16 COMPREHENSIVE VERIFICATION CHECKS PASSED!
==================================================================
```

---

## 7. Git & Submission Guidelines

* **Repository:** `https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System`
* **Development Branch:** `Cibi-K`
* **Commit Message:** `"Complete TrustShare Milestone 1 implementation and documentation"`

---

## 8. License & Program Attribution

This project is developed by **Cibi K** as part of the **Infosys Springboard Internship Program**. All architectural specifications, database schemas, and workflows strictly follow the program requirements.
