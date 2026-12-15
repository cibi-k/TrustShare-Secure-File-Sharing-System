# TrustShare – Vercel & Production Deployment Guide

This guide covers deploying TrustShare's **React + Vite Frontend** to **Vercel** and hosting the **FastAPI Backend** with **PostgreSQL** and **AWS S3**.

---

## 1. Architecture Split Rationale (Why Vercel Hosts Frontend Only)

Vercel is configured for the **React SPA (`frontend/`)**. The FastAPI backend (`backend/`) uses persistent ASGI streaming, large multi-part encrypted uploads, native `psycopg2` PostgreSQL pooling, and optional AWS profile/container runtime dependencies suited for **Render**, **Railway**, **Fly.io**, or **AWS ECS/EC2** (`render.yaml` & `backend/Dockerfile` are included).

---

## 2. Backend Deployment Setup (Render / Docker Host)

1. Provision a managed **PostgreSQL** database (e.g., Render PostgreSQL, Supabase, Neon, or AWS RDS) and obtain its `DATABASE_URL` (`postgresql+psycopg2://...`).
2. Deploy the FastAPI service from branch `Cibi-K` using [`render.yaml`](../render.yaml) or [`backend/Dockerfile`](../backend/Dockerfile).
3. Configure these **Backend Environment Variables** safely in the hosting dashboard (never commit secrets):
   - `ENVIRONMENT=production` *(enforces strict fail-safe startup requiring `FILE_ENCRYPTION_KEY` without local keyfile fallback)*
   - `STORAGE_TYPE=s3`
   - `ENCRYPTION_ENABLED=true`
   - `FILE_ENCRYPTION_KEY=<64-hex-or-base64-secret>` *(preserve existing key value across redeploys to maintain access to existing S3 encrypted files)*
   - `SECRET_KEY=<random-64-char-jwt-signing-secret>`
   - `DATABASE_URL=<production-postgres-url>`
   - `AWS_ACCESS_KEY_ID=<scoped-iam-access-key>`
   - `AWS_SECRET_ACCESS_KEY=<scoped-iam-secret-key>`
   - `AWS_REGION=ap-south-1`
   - `AWS_S3_BUCKET_NAME=trustshare-cibi-k-2026-files`
   - `AWS_S3_PREFIX=trustshare-vault`
   - `FRONTEND_URL=https://<your-vercel-app>.vercel.app`
   - `PUBLIC_APP_URL=https://<your-vercel-app>.vercel.app`
   - `CORS_ORIGIN_REGEX=https://.*\.vercel\.app`
   - `GOOGLE_CLIENT_ID=<your-google-oauth-client-id>.apps.googleusercontent.com`
   - `RESEND_API_KEY=<your-resend-api-key>`
   - `EMAIL_FROM=TrustShare <onboarding@resend.dev>` *(replace with verified custom domain sender before public email rollout)*
   - `EMAIL_ENABLED=true`
   - `TRUSTED_PROXY_IPS=127.0.0.1/32,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`
   - `FORWARDED_ALLOW_IPS=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16`
   - `ENABLE_DEMO_SEED=false` *(automatically forced off in production)*
   - Cookie / Session Architecture (choose **Option A** or **Option B**):
     - **Option A — Custom Same-Site Domain *(Recommended for Strict Browsers/Safari ITP)*:** Host frontend at `https://app.yourdomain.com` and backend at `https://api.yourdomain.com`, setting `FRONTEND_URL=https://app.yourdomain.com`, `REFRESH_COOKIE_DOMAIN=.yourdomain.com`, and `REFRESH_COOKIE_SAMESITE=lax`.
     - **Option B — Cross-Site Default Domains (`vercel.app` + `onrender.com`):** Leave `REFRESH_COOKIE_DOMAIN` empty and `REFRESH_COOKIE_SAMESITE=none` (default in production with `Secure=True; HttpOnly`); set exact `FRONTEND_URL` so credentialed CORS & `Origin` + `X-TrustShare-CSRF` validation permit cookie rotation.
   - Optional: `MONGODB_URL`, `REDIS_URL` (when external Atlas/Upstash/Redis instances are provisioned).
4. **Apply Database Migrations Safely via Alembic:**
   - For a fresh managed PostgreSQL database:
     ```bash
     cd backend
     python -m alembic upgrade head
     ```
   - For a pre-existing populated database created before Alembic adoption (preserving all data):
     ```bash
     cd backend
     python -m alembic stamp head
     python -m alembic check
     ```
5. Verify backend health once deployed:
   `GET https://<your-backend-host>/api/v1/health/databases` -> confirm PostgreSQL and S3 both report `"connected"`.

---

## 3. Frontend Vercel Configuration (`frontend/vercel.json`)

[`frontend/vercel.json`](../frontend/vercel.json) is pre-configured with:
- **Framework:** `vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrite:** `/(.*) -> /index.html` (ensuring `/?share=<token>` and routes resolve cleanly)
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`

---

## 4. Vercel Preview & Production Deployment Steps

### Local CLI Status Check Performed
Running `vercel whoami` in this environment returned:
`Error: The specified token is not valid. Use vercel login to generate a new token.`

### Steps to Execute Live Deployment
1. **Authenticate CLI or Connect GitHub Repository:**
   - **Option A (Vercel Dashboard — Recommended):** Import the repository on [vercel.com](https://vercel.com), set **Root Directory** to `frontend`, choose branch `Cibi-K`, set Environment Variables `VITE_API_URL=https://<your-backend-host>/api/v1` and `VITE_GOOGLE_CLIENT_ID=<your-google-oauth-client-id>.apps.googleusercontent.com`, and click **Deploy**.
   - **Option B (Vercel CLI):**
     ```powershell
     cd frontend
     vercel login
     vercel --prod
     ```
2. **Preview Verification Checklist:**
   - Open the generated Vercel preview URL (`https://...vercel.app`).
   - Confirm Landing Page loads (`HTTP 200`, `0` console errors).
   - Confirm Login against `VITE_API_URL` succeeds (`200 OK`, no CORS blocks).
   - Upload a small test file, verify preview/download + SHA-256 checksum, create a share link, revoke it, and confirm Activity & Audit Logs record each step.
