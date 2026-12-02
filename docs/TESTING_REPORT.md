# TrustShare — Milestone 2 & AWS S3 Testing Report

This report documents the post-edit verification runs executed against the completed TrustShare Milestone 2 codebase, PostgreSQL 17, and private AWS S3 bucket `trustshare-cibi-k-2026-files`.

---

## 1. Environment Under Test

| Component | State During Test Run |
| :--- | :--- |
| **PostgreSQL 17 (`trustshare_db`, `127.0.0.1:5432`)** | Live Connected |
| **AWS S3 (`trustshare-cibi-k-2026-files`, `ap-south-1`, `AWS_PROFILE=trustshare-dev`)** | Live Connected (`arn:aws:iam::358415125603:user/trustshare-app`) |
| **MongoDB (`27017`)** | Offline locally (verified via safe fallback + mock unit check) |
| **Redis (`6379`)** | Offline locally (verified via safe fallback + mock unit check) |

---

## 2. Automated Test Summary

| Suite | Scope & Execution Mode | Passed | Failed | Skipped |
| :--- | :--- | :---: | :---: | :---: |
| `backend/test_e2e.py` | **Real PostgreSQL 17 + Real AWS S3** core Milestone 1/storage regression checks | **16** | **0** | **0** |
| `backend/test_milestone2.py` | **Real HTTP (`uvicorn`) + PostgreSQL 17 + Live AWS S3** Milestone 2 crypto, sharing & RBAC suite | **12** | **0** | **0** |
| `backend/test_phase1_phase2.py` (Real) | **Real AWS STS/S3 + PostgreSQL 17** health, anonymous block (`403`), ciphertext verification, presigned URL HTTPS download, expiry (`410`), revocation (`410`), S3 deletion cleanup | **5** | **0** | **0** |
| `backend/test_phase1_phase2.py` (Mocks) | **Mock-Based Unit Tests** for offline MongoDB CRUD/indexes, offline Redis JSON/TTL/counter helpers, and `botocore.stub.Stubber` S3 check | **3** | **0** | **0** |
| `frontend` (`npm run build`) | **Production Vite Bundle** build check (`dist/`) | **1** | **0** | **0** |
| **Total Verified Checks** | — | **37** | **0** | **0** |

---

## 3. Live Real Integration Highlights

1. **AWS Identity & Private Bucket Security:**
   - Verified `boto3.Session(profile_name="trustshare-dev", region_name="ap-south-1")` STS identity (`user/trustshare-app`).
   - Verified anonymous unauthenticated HTTP `GET` to `https://trustshare-cibi-k-2026-files.s3.ap-south-1.amazonaws.com/` returned `403`.
2. **Real At-Rest Encryption Proof on AWS S3:**
   - Retrieved raw uploaded S3 objects directly via `s3.get_object(...)`.
   - Verified `ServerSideEncryption == "AES256"`, raw bytes start with magic envelope header `b"TSENC1"`, and plaintext bytes do **not** appear anywhere in the stored S3 object.
3. **Presigned Download URL Bug Found & Fixed:**
   - Live S3 integration testing identified `AuthorizationQueryParametersError` (`400`) when `boto3` generated global `s3.amazonaws.com` presigned URLs for `ap-south-1`.
   - Fixed `S3StorageProvider._get_client()` to use the regional virtual-hosted endpoint `https://s3.<region>.amazonaws.com` + `s3v4`, after which real HTTPS `GET` returned `200 OK`.
4. **Access Control, Expiration, Revocation & Audit:**
   - Verified unauthorized cross-user download/presign requests return `404`/`403`.
   - Verified expired and owner-revoked sharing links return `410 Gone`.
   - Confirmed PostgreSQL `AuditLog` entries for `UPLOAD`, `DOWNLOAD`, `INTEGRITY_VERIFY`, `S3_PRESIGNED_URL`, `SHARE`, `SHARE_REVOKE`, and `DELETE`, followed by S3 object cleanup confirmed via `head_object` `404`/`NoSuchKey`.

---

## 4. Live Frontend Browser Verification (`http://127.0.0.1:5173/`)

Verified via Playwright against the running Vite + FastAPI + PostgreSQL + AWS S3 stack:
- **Login, Dashboard & Upload:** Logged in as User, uploaded `s3_ui_test.txt`, confirmed **AWS S3 Private Bucket**, ran **Verify Encryption & Integrity Now**, generated a live **Presigned URL**, downloaded decrypted plaintext, tested share creation + revocation, and permanently deleted the temporary test object from Trash.
- **Admin Governance & Guest Guard:** Confirmed Admin Governance displays `Relational DB: POSTGRESQL (connected)` and `Storage Engine: AWS S3 (S3 connected (trustshare-cibi-k-2026-files))`, and confirmed Guest read-only view blocks write actions cleanly.
- **Session Transition Fix:** Fixed a transient `401` on `/dashboard/stats` and preserved `Trash` tab during Logout -> Admin login in `frontend/src/App.jsx` and narrow-viewport overlap in `FileShareModal.jsx`; re-verification confirmed **0 console errors** and **0 failed API requests**.
