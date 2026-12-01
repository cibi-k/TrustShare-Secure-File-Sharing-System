<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="TrustShare – Secure File-Sharing System Banner" width="100%" />

<br />
<br />

# TrustShare – Secure File-Sharing System

**A minimal, role-governed file-sharing and collaboration platform built with React, Tailwind CSS, and FastAPI.**

[![Status](https://img.shields.io/badge/Milestone_1-Completed-15803D?style=flat-square)](./docs/MILESTONE1_STATUS.md)
[![Branch](https://img.shields.io/badge/Branch-Cibi--K-166534?style=flat-square)](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System/tree/Cibi-K)
[![React](https://img.shields.io/badge/React-18.3-15803D?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-166534?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-15803D?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Python](https://img.shields.io/badge/Python-3.12-166534?style=flat-square&logo=python&logoColor=white)](https://www.python.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-DCFCE7?style=flat-square&labelColor=166534)](./LICENSE)

[Overview](#project-overview) · [Timeline](#milestone-timeline) · [Features](#key-features) · [Screenshots](#application-screenshots) · [Architecture](#project-architecture) · [Setup](#how-to-install-and-run) · [Docs](#project-documentation)

</div>

---

<a id="milestone-timeline"></a>
## Milestone Timeline

> Development follows a phased four-stage delivery roadmap for the **Infosys Springboard Internship Program**.

<div align="center">
  <a href="./docs/MILESTONE1_STATUS.md">
    <img src="./docs/assets/milestone-timeline.svg" alt="TrustShare Single-Line Milestone Timeline" width="960" />
  </a>
</div>

<details>
<summary>View compact milestone status table (static fallback)</summary>

| Stage | Focus Area | Status | Notes |
| :--- | :--- | :--- | :--- |
| **Milestone 1** | Project Initialization, Design & Core Setup | **COMPLETED** | Core auth, RBAC, upload/download, folders, sharing, dashboard, and UI delivered |
| **Milestone 2** | Databases & Server-Side Encryption | **UPCOMING** | Full PostgreSQL/MongoDB/Redis deployment & AES-256 encryption at rest |
| **Milestone 3** | Cloud Storage & Extended Collaboration | **PLANNED** | Cloud object storage adapters (AWS S3 / Azure Blob) & collaboration controls |
| **Final Milestone** | Security Hardening & Final Deployment | **PLANNED** | Production HTTPS deployment, final QA verification, and final review |

</details>

---

<a id="project-overview"></a>
## Project Overview

**TrustShare** is a web-based secure file-sharing and workspace management platform designed to help teams store, organize, verify, and exchange files safely under explicit permission boundaries.

- **Why It Was Built:** Developed as part of the **Infosys Springboard Internship Program** to apply secure full-stack engineering, clean UI/UX design, and modular cloud-ready backend architecture.
- **Problem Solved:** Conventional ad-hoc file sharing lacks role-based access enforcement, link expiration controls, file integrity checks, and unified activity visibility.
- **Core Purpose:** Provide an intuitive, distraction-free platform where users can authenticate safely, organize files into folders, verify file integrity via SHA-256 checksums, and distribute expiring access links.

---

<a id="key-features"></a>
## Key Features

| Feature | Summary |
| :--- | :--- |
| **🔐 Authentication & Registration** | Sign-up and sign-in workflows backed by salted `bcrypt` password hashing and stateless HS256 JWT tokens. |
| **🛡️ Role-Based Access Control** | Enforces **`Admin`**, **`User`**, and **`Guest`** tiers at both API dependency guards and UI controls. |
| **📊 Clean Workspace Dashboard** | Real-time file counts, storage quota meter, category filter pills, recent files list, and recent audit activity. |
| **📤 Secure Upload & Download** | Drag-and-drop uploads with progress tracking, file extension allowlisting, duplicate name resolution, and binary downloads. |
| **📁 Folder Management** | Create custom color-tagged folders, filter files by folder breadcrumbs, and safely remove folders without losing contents. |
| **🔗 Expiring File Sharing** | Generate unique share tokens (`/api/v1/files/shared/{token}`) with `Viewer`/`Editor` levels and 24h–30d expiration. |
| **🧬 SHA-256 Integrity Checksum** | Computes streaming SHA-256 digests on every uploaded file and exposes copyable verification hashes in File Details. |
| **⭐ Starred & Trash Views** | Pin important assets to **Starred**, soft-delete items to **Trash**, or permanently delete files to reclaim quota. |
| **📜 Activity Tracking** | Logs authentication, uploads, downloads, share link creation, and deletions into user audit feeds. |

---

<a id="technology-stack"></a>
## Technology Stack

TrustShare maintains a strict boundary between **actively running Milestone 1 components** and **configured/planned Milestone 2+ integrations**.

| Layer | Actively Used (Milestone 1) | Configured / Planned (Upcoming Milestones) |
| :--- | :--- | :--- |
| **Frontend** | React `18.3.1`, Vite `5.4`, Tailwind CSS `3.4`, Axios, Lucide Icons | Extended UI views for upcoming collaborative & encryption workflows |
| **Backend** | Python `3.12`, FastAPI `0.115.0`, Pydantic `2.9.2`, SQLAlchemy `2.0.35`, Uvicorn | Production reverse-proxy & HTTPS gateway hardening |
| **Database** | SQLite local relational default (Users, Folders, Files, Permissions, AuditLogs) | PostgreSQL `16`, MongoDB `7.0`, and Redis `7` (`docker-compose.yml` & client drivers staged; graceful fallback active) |
| **Storage & Security** | `LocalStorageProvider`, `passlib` + `bcrypt`, `python-jose` JWT, RBAC guards, SHA-256 | AES-256 server-side encryption at rest, AWS S3 / Azure Blob Storage providers |

---

<a id="application-screenshots"></a>
## Application Screenshots

All screenshots below are captured directly from the running TrustShare Milestone 1 interface.

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/login.png" alt="TrustShare Login Screen" />
      <br />
      <sub><strong>1. Login Page</strong> — Minimal card with password toggle and quick demo access</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/register.png" alt="TrustShare Registration Screen" />
      <br />
      <sub><strong>2. Registration Page</strong> — Account sign-up with User, Admin, and Guest role selection</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/dashboard.png" alt="TrustShare Dashboard Screen" />
      <br />
      <sub><strong>3. Dashboard</strong> — Live storage metrics, category filters, recent files & activity</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/file-management.png" alt="TrustShare File Management Screen" />
      <br />
      <sub><strong>4. File Management</strong> — Folder pills, breadcrumbs, and file action controls</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/upload.png" alt="TrustShare File Upload Modal" />
      <br />
      <sub><strong>5. File Upload Modal</strong> — Drag-and-drop zone, folder assignment & upload trigger</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/sharing.png" alt="TrustShare File Sharing Modal" />
      <br />
      <sub><strong>6. File Sharing Modal</strong> — Viewer/Editor permissions, expiry & copyable link</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="./docs/assets/screenshots/guest-view.png" alt="TrustShare Guest Read-Only RBAC View" />
      <br />
      <sub><strong>7. Guest View (RBAC)</strong> — Read-only badge with write controls cleanly restricted</sub>
    </td>
    <td width="50%" align="center" valign="middle">
      <img src="./docs/assets/screenshots/mobile-view.png" alt="TrustShare Mobile Responsive Dashboard" width="215" />
      <br />
      <sub><strong>8. Mobile Responsive View</strong> — Clean stacked layout (<code>390×844</code>) with drawer navigation</sub>
    </td>
  </tr>
</table>

---

<a id="project-documentation"></a>
## Project Documentation

### Formal Milestone 1 Deliverables (`.docx`)

| # | Document | Focus |
| :-: | :--- | :--- |
| 1 | [**Project Objectives and Secure Collaboration Workflows**](./docs/word_documents/TrustShare_Project_Objectives_and_Secure_Collaboration_Workflows.docx) | Scope, user roles, threat model, and collaboration lifecycle |
| 2 | [**System Architecture and Database Schema**](./docs/word_documents/TrustShare_System_Architecture_and_Database_Schema.docx) | Multi-tier design, ER schema, storage interface, and caching strategy |
| 3 | [**UI Wireframes and Workflow Planning**](./docs/word_documents/TrustShare_UI_Wireframes_and_Workflow_Planning.docx) | Design palette (`#166534`, `#15803D`, `#DCFCE7`), layouts & user journeys |
| 4 | [**Milestone 1 Application Screenshots – Every View**](./docs/word_documents/TrustShare_Milestone1_Screenshots_Every_View.docx) | Complete visual gallery covering all 13 desktop, modal, role & mobile views |

<details>
<summary>Additional technical Markdown specifications in <code>docs/</code></summary>

- [`docs/SYSTEM_ARCHITECTURE.md`](./docs/SYSTEM_ARCHITECTURE.md) — Architecture blueprint and layer responsibilities
- [`docs/DATABASE_SCHEMA.md`](./docs/DATABASE_SCHEMA.md) — Relational, document, and key-value schema details
- [`docs/USER_WORKFLOWS.md`](./docs/USER_WORKFLOWS.md) — End-to-end sequence diagrams
- [`docs/API_DOCUMENTATION.md`](./docs/API_DOCUMENTATION.md) — REST endpoint specifications
- [`docs/UI_WIREFRAMES.md`](./docs/UI_WIREFRAMES.md) — Component wireframes and UI rules
- [`docs/MILESTONE1_STATUS.md`](./docs/MILESTONE1_STATUS.md) — Milestone 1 task verification tracker
- [`docs/DEMONSTRATION_CHECKLIST.md`](./docs/DEMONSTRATION_CHECKLIST.md) — Step-by-step evaluation walkthrough

</details>

---

<a id="project-architecture"></a>
## Project Architecture

TrustShare separates presentation, API validation/business logic, and modular storage & data drivers:

```mermaid
flowchart LR
    FE["React 18 + Tailwind Frontend\n(Axios + JWT Bearer Interceptor)"] -->|"REST API / JSON & Multipart"| API["FastAPI Backend\n(Auth, RBAC Guards, Validation, SHA-256)"]

    API -->|"SQLAlchemy 2.0"| DB[("Relational Database\nSQLite (M1 Default) / PostgreSQL (M2)")]
    API -->|"StorageProvider"| FS[("File Storage\nLocal Disk (M1) / Cloud Object Storage (Planned)")]
    API -.->|"Drivers + Safe Fallback"| AUX[("Telemetry & Cache\nMongoDB & Redis (Configured for M2)")]

    classDef primary fill:#15803D,stroke:#166534,color:#FFFFFF,stroke-width:1.5px;
    classDef soft fill:#DCFCE7,stroke:#15803D,color:#166534,stroke-width:1.5px;
    classDef neutral fill:#F8FAFC,stroke:#CBD5E1,color:#334155,stroke-width:1.5px;

    class FE,API primary;
    class DB,FS soft;
    class AUX neutral;
```

---

<a id="how-to-install-and-run"></a>
## How to Install and Run

### Prerequisites

- **Python** `3.10+` (verified with Python `3.12`)
- **Node.js** `18+` and **npm**
- **Git**

### 1. Clone the Repository

```bash
git clone -b Cibi-K https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System.git
cd TrustShare-Secure-File-Sharing-System
```

### 2. Backend Setup & Startup

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> Copy `backend/.env.example` to `backend/.env` before starting if you want custom configuration. By default, SQLite initializes automatically (`trustshare.db`) along with non-blocking fallback if external database services are offline.

### 3. Frontend Setup & Startup

Open a second terminal from the repository root:

```bash
cd frontend
npm install
npm run dev
```

### Local Service URLs

| Service | URL |
| :--- | :--- |
| **Web Application (Frontend)** | `http://localhost:5173` |
| **Backend API Root** | `http://127.0.0.1:8000` |
| **Interactive Swagger API Docs** | `http://127.0.0.1:8000/docs` |

> **Demo Access:** Pre-seeded accounts for `User`, `Admin`, and `Guest` roles can be filled in one click directly from the Login page, or you can register a new account on the Sign Up view.

<details>
<summary>Verification commands (build & automated QA)</summary>

```bash
# Frontend production build check
cd frontend && npm run build

# Backend end-to-end QA suite (16 checks)
cd backend && python -u test_e2e.py
```

</details>

---

## Security Highlights

Only verified Milestone 1 controls implemented in the active codebase are listed below:

- **Password Hashing:** User credentials are salted and hashed with `bcrypt` via `passlib` before persistence; plaintext passwords are never stored.
- **Stateless JWT Authentication:** Login issues signed `HS256` JSON Web Tokens attached automatically by the Axios request interceptor.
- **Role-Based Access Control (RBAC):** FastAPI route dependencies (`get_current_user`, `require_admin`, `require_not_guest`) restrict write operations for `Guest` accounts, mirrored cleanly in the UI.
- **Streaming SHA-256 Integrity:** Every uploaded file is hashed chunk-by-chunk during upload so file checksums can be inspected and compared against tampering.
- **Upload Guardrails:** Enforces an allowed extension policy (blocking executable extensions), a configurable `50 MB` file limit, and per-user storage quotas (`1 GB` default).
- **Expiring Share Tokens:** File sharing issues time-limited access tokens (`24 hours` to `30 days`) validated server-side on download.

> **Milestone Boundary Note:** Server-side AES-256 encryption at rest and live production PostgreSQL/MongoDB/Redis service orchestration are intentionally scheduled for upcoming milestones and are **not** claimed as active in Milestone 1.

---

## Future Development

Planned work aligned with the project milestone roadmap:

- **Milestone 2 (Upcoming):** Full production PostgreSQL, MongoDB, and Redis service integration, plus AES-256 server-side encryption at rest.
- **Milestone 3 (Planned):** Cloud object storage integrations (AWS S3 / Azure Blob Storage) behind the existing `StorageProvider` interface and extended collaboration features.
- **Final Milestone (Planned):** HTTPS/TLS deployment hardening, end-to-end validation, and final project presentation.

---

## Project Information

| Attribute | Details |
| :--- | :--- |
| **Project Name** | TrustShare – Secure File-Sharing System |
| **Program** | Infosys Springboard Internship Program |
| **Repository** | [TrustShare-Secure-File-Sharing-System](https://github.com/springboardmentor3010s/TrustShare-Secure-File-Sharing-System) |
| **Development Branch** | `Cibi-K` |
| **Current Status** | **Milestone 1 Completed** |
| **License** | [MIT License](./LICENSE) |
