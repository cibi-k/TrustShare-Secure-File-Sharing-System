# TrustShare — Multi-Database & AWS S3 Cloud Storage Guide

This guide explains how **PostgreSQL 17**, **MongoDB**, **Redis**, and **AWS S3 (`boto3`)** are integrated into TrustShare, what is currently live, and how to enable optional services cleanly on Windows.

---

## 1. Current Service Integration Matrix

| Component | Integration Status | Behavior When Unavailable / Unconfigured |
| :--- | :--- | :--- |
| **PostgreSQL 17 (`127.0.0.1:5432`)** | **Connected & Primary (`trustshare_db`)** | `SQLite` fallback (`backend/trustshare.db`) remains intact and non-deleted |
| **MongoDB (`27017`)** | **Implemented (PyMongo CRUD + Indexes); Local Daemon Offline** | Safe 30s cooldown fallback; primary relational `audit_logs` remains active |
| **Redis (`6379`)** | **Implemented (JSON Cache, TTL, Counters, Session Revocation); Local Daemon Offline** | In-memory rate limiting + PostgreSQL `revoked_tokens` fallback |
| **AWS S3 (`boto3` `S3StorageProvider`)** | **Connected & Verified (`trustshare-cibi-k-2026-files`, `ap-south-1`, `AWS_PROFILE=trustshare-dev`)** | Falls back cleanly to `LocalStorageProvider` (`backend/storage_root/`) while routing per-file `storage_provider` (`local` vs `s3`) |

---

## 2. PostgreSQL 17 & Safe SQLite Migration

1. Ensure Windows PostgreSQL 17 service (`postgresql-x64-17`) is running on `127.0.0.1:5432`.
2. Create the database (once):
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -c "CREATE DATABASE trustshare_db;"
   ```
3. Set `DATABASE_URL` in gitignored `backend/.env`:
   ```env
   DATABASE_URL=postgresql+psycopg2://postgres@127.0.0.1:5432/trustshare_db
   ```
4. Migrate existing data from `backend/trustshare.db` (idempotent, read-only on SQLite):
   ```powershell
   cd backend
   python migrate_sqlite_to_postgres.py
   ```

---

## 3. Enabling MongoDB & Redis Locally on Windows

> **Note:** TrustShare continues to run cleanly without local MongoDB or Redis daemons installed. When you want live document audit streaming and Redis caching locally, choose **Option A (Docker + WSL2)** or **Option B (Native Windows Binaries)**.

### Option A — Docker Desktop (Recommended with `docker-compose.yml`)
Docker Desktop requires WSL 2 (or Hyper-V) on Windows:
1. Open an **Administrator PowerShell** and install WSL2:
   ```powershell
   wsl --install
   ```
2. Reboot Windows when prompted.
3. Launch **Docker Desktop** from the Start Menu and wait until the engine status reads **Running**.
4. Start PostgreSQL, MongoDB, and Redis containers from the repository root:
   ```powershell
   docker compose up -d mongodb redis
   ```
   *(If PostgreSQL 17 is already running on host port `5432`, do not start the compose `postgres` service unless you stop the local Windows service or change the host port mapping.)*
5. Verify live connectivity:
   ```powershell
   python backend/test_phase1_phase2.py
   ```

### Option B — Native Windows Service Installation via `winget`
1. **MongoDB Community Server (`27017`):**
   ```powershell
   winget install --id MongoDB.Server -e
   ```
   Verify service `MongoDB` is started (`net start MongoDB` in Administrator PowerShell).
2. **Redis-compatible Server (Memurai Developer on `6379`):**
   ```powershell
   winget install --id Memurai.MemuraiDeveloper -e
   ```
   Verify service `Memurai` is listening on `127.0.0.1:6379`.

---

## 4. Configuring AWS S3 Private Bucket & Least-Privilege IAM Credentials

### Step 1: Create a Private S3 Bucket
1. Open **AWS Console -> Amazon S3 -> Create bucket**.
2. Choose a unique bucket name (for example `trustshare-vault-prod-12345`) and region (e.g., `ap-south-1`).
3. Keep **Block *all* public access** **ENABLED** (all 4 checkboxes ON). Never allow public bucket policies or ACLs.
4. Enable **Default encryption**: **Amazon S3 managed keys (SSE-S3)** (and TrustShare additionally applies application-layer **AES-256-GCM** envelope encryption before upload).
5. (Recommended) Under **Permissions -> Cross-origin resource sharing (CORS)**, allow `GET` from `http://localhost:5173` if opening presigned URLs directly from browser workflows.

### Step 2: Create a Dedicated IAM User with Least-Privilege Policy
1. Open **AWS Console -> IAM -> Policies -> Create policy -> JSON**.
2. Paste this scoped policy replacing `<YOUR-BUCKET-NAME>`:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Sid": "TrustShareBucketProbe",
         "Effect": "Allow",
         "Action": [
           "s3:ListBucket",
           "s3:GetBucketLocation"
         ],
         "Resource": "arn:aws:s3:::<YOUR-BUCKET-NAME>"
       },
       {
         "Sid": "TrustShareVaultObjects",
         "Effect": "Allow",
         "Action": [
           "s3:PutObject",
           "s3:GetObject",
           "s3:DeleteObject"
         ],
         "Resource": "arn:aws:s3:::<YOUR-BUCKET-NAME>/trustshare-vault/*"
       }
     ]
   }
   ```
3. Create an IAM user (e.g. `trustshare-s3-uploader`), attach only this policy, open **Security credentials -> Create access key** (Application running outside AWS), and copy `Access key ID` and `Secret access key`.

### Step 3: Enable S3 in Local `backend/.env` (Never Commit Secrets!)
For local development using an AWS CLI profile (`aws configure --profile trustshare-dev`, **zero plaintext keys in `.env`**):
```env
STORAGE_TYPE=s3
AWS_PROFILE=trustshare-dev
AWS_REGION=ap-south-1
AWS_S3_BUCKET_NAME=trustshare-cibi-k-2026-files
AWS_S3_PREFIX=trustshare-vault
AWS_S3_PRESIGNED_EXPIRY_SECONDS=300
```
For production/container deployments without a local AWS CLI profile, keep `AWS_PROFILE=` empty and inject `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` cleanly at runtime via environment variables.

### How Hybrid Local + S3 Encryption Works
- **Upload (`STORAGE_TYPE=s3`):** Files are hashed with plaintext `SHA-256`, encrypted at application layer via `AES-256-GCM` (`TSENC1` + HKDF per-file key), and uploaded to S3 with `ServerSideEncryption="AES256"`. The database records `storage_provider="s3"`.
- **Previously Uploaded Local Files:** Records with `storage_provider="local"` automatically route back to `LocalStorageProvider` during download, integrity verification, and deletion so existing files never break when switching `STORAGE_TYPE`.
- **Authenticated Download (`/api/v1/files/{id}/download`):** Transparently fetches the encrypted object from S3, verifies `AES-256-GCM` tag & `SHA-256`, and streams decrypted plaintext.
- **Presigned S3 URL (`/api/v1/files/{id}/presigned-url`):** Uses regional endpoint `https://s3.<region>.amazonaws.com` + SigV4 virtual-hosted addressing to generate a short-lived private `get_object` URL for direct S3 object retrieval (direct presigned S3 objects retain their `TSENC1` envelope when `ENCRYPTION_ENABLED=true`).
