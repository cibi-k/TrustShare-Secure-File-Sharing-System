# TrustShare – Project Milestone Timeline

**Project:** TrustShare – Secure File-Sharing System  
**Internship:** Infosys Springboard  
**Active Development Branch:** `Cibi-K`

---

## Overall Progress

![TrustShare Milestone Timeline](./assets/milestone-timeline.svg)

| Milestone | Title | Scope & Deliverables | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Milestone 1** | Project Foundation | Requirements analysis, architecture & schema design, UI wireframes, FastAPI + React setup, JWT auth, RBAC (`Admin`/`User`/`Guest`), folders & initial file management | **COMPLETED** | [`MILESTONE1_STATUS.md`](./MILESTONE1_STATUS.md) |
| **Milestone 2** | Secure Storage & File Sharing | Live PostgreSQL 17 (`trustshare_db`), AWS S3 private bucket integration (`trustshare-cibi-k-2026-files` via `trustshare-dev`), `AES-256-GCM` (`TSENC1`) encryption & decryption, `SHA-256` verification, expiring & revocable share links | **COMPLETED** | [`MILESTONE2_REPORT.md`](./MILESTONE2_REPORT.md) |
| **Milestone 3** | Monitoring & Analytics | **(i)** Activity Monitoring System, **(ii)** Immutable Audit Logging Workflows, **(iii)** In-App Notification & Security Alert System, **(iv)** File Activity & Security Reports + CSV Export, **(v)** Storage Analytics & Usage Dashboard (+ Live AWS S3 metrics), **(vi)** Suspicious Activity Detection Engine | **COMPLETED** *(Verified Live on PostgreSQL & S3)* | [`MILESTONE3_REPORT.md`](./MILESTONE3_REPORT.md) |
| **Milestone 4** | Testing & Deployment | Final performance/load testing, responsive refinement, Docker container orchestration & production HTTPS deployment hardening | **PLANNED** | — |
