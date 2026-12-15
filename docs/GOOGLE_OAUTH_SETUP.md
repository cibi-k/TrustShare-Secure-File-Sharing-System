# TrustShare — Stage 3 Google OAuth Setup & Architecture Guide

This guide documents the Google Identity Services (OAuth 2.0 / OIDC ID Token) integration for **TrustShare – Secure File-Sharing System**.

---

## 1. Google Cloud Console Configuration

- **Google Cloud Project:** `TrustShare` (`trustshare-517804`)
- **Application Type:** Web application
- **OAuth Client Name:** `TrustShare Web Client`
- **Publishing Status:** Testing (External)
- **Authorized JavaScript Origins (Local Development):**
  - `http://localhost:5173`
- **Test Users:**
  - While the OAuth consent screen is in **Testing** mode, only Google accounts explicitly listed under **OAuth consent screen → Test users** can complete sign-in.

> **Note:** TrustShare verifies Google-signed OIDC ID tokens issued via Google Identity Services (`https://accounts.google.com/gsi/client`) directly on the FastAPI backend (`google.oauth2.id_token.verify_oauth2_token`), so no client-side authorization-code redirect secret is required in the React bundle. Keep `GOOGLE_CLIENT_SECRET` out of `frontend/` at all times.

---

## 2. Environment Variables

Configure these variables locally in gitignored `.env` files (**never commit real credentials to Git**):

### Backend (`backend/.env`)

```env
GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
# Optional (only needed if future server-side code exchange is enabled):
GOOGLE_CLIENT_SECRET=your-google-client-secret-optional
```

### Frontend (`frontend/.env`)

```env
# Public OAuth Client ID only (safe for Vite browser bundle):
VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
```

Placeholder templates are provided in:
- `.env.example`
- `frontend/.env.example`
- `render.yaml`

---

## 3. Authentication & Security Architecture

### Login Flow (`GET /api/v1/auth/google/challenge` + `POST /api/v1/auth/google`)

1. The frontend requests a short-lived signed security challenge from `GET /api/v1/auth/google/challenge` containing:
   - `state` (cryptographically random token)
   - `nonce` (cryptographically random OIDC nonce)
   - `challenge_token` (server-signed 5-minute HS256 JWT binding `state` + `nonce` + unique `jti`)
2. Google Identity Services initializes with `VITE_GOOGLE_CLIENT_ID` and `nonce` and prompts the user in a Google popup.
3. The frontend submits `{ credential, state, challenge_token }` to `POST /api/v1/auth/google` (enforcing CORS + CSRF `Origin` / `X-TrustShare-CSRF` verification).
4. The backend:
   - Validates `challenge_token` signature, expiry, constant-time `state` match, and consumes `jti` via `RevokedToken` (single-use anti-replay protection).
   - Verifies the Google ID token cryptographically using `google.oauth2.id_token.verify_oauth2_token(...)` against Google public certificates.
   - Enforces:
     - `iss` in `("https://accounts.google.com", "accounts.google.com")`
     - `aud == GOOGLE_CLIENT_ID`
     - Unexpired `exp`
     - Non-empty stable Google subject (`sub`)
     - `email_verified is True` (strict boolean check)
     - Nonce claim matches the challenge `nonce`
5. Session issuance matches Stage 2.1 architecture:
   - Short-lived Access JWT returned in JSON and held in **JavaScript memory only** (`tokenStorage.js`).
   - Long-lived Refresh Token issued exclusively in an **`HttpOnly` cookie** (`Path=/api/v1/auth`) with atomic rotation and token-family reuse detection.
   - Zero refresh tokens in `localStorage`, `sessionStorage`, or JSON response bodies.

### Provisioning & Privilege Rules

- New Google sign-ups are always provisioned with `role="User"`, `auth_provider="google"`, `hashed_password=None`, and `google_sub=<sub>`.
- Google OAuth **cannot** self-provision an `Admin` account.
- Pre-linked existing accounts retain their existing role (`Admin`, `User`, or `Guest`) and deactivated accounts are rejected with `403 Forbidden`.

---

## 4. Safe Account-Linking Workflow (Anti-Takeover Protection)

TrustShare **never** auto-links a Google sign-in to an existing local account solely by email address.

- If an unlinked local account with the same email already exists, `POST /api/v1/auth/google` rejects the sign-in with `409 Conflict` and records an `UNAUTHORIZED_ACCESS` audit event without exposing account internals or attaching `google_sub`.
- To link Google to an existing local account:
  1. Sign in first using your existing local email and password.
  2. Navigate to **Settings → Account Identity → Google Sign-In Link**.
  3. Complete Google Sign-In, which calls `POST /api/v1/auth/google/link` under your authenticated session.
  4. Backend verifies:
     - Verified Google email matches your authenticated TrustShare account email.
     - The `google_sub` is not already linked to a different user (`409 Conflict` otherwise).
     - Updates `google_sub` and sets `auth_provider="both"` (preserving password login).
- Users with `has_password=True` can explicitly unlink Google via `POST /api/v1/auth/google/unlink` (resets `google_sub=None`, `auth_provider="local"`). Google-only accounts (`has_password=False`) cannot unlink their sole authentication method.

---

## 5. Production Configuration Requirements

Before enabling Google Sign-In in production (Vercel frontend + Render backend):

1. In **Google Cloud Console → Credentials → TrustShare Web Client**, add your exact production frontend origin (e.g., `https://your-trustshare-app.vercel.app`) to **Authorized JavaScript origins** (without trailing slashes).
2. Configure `GOOGLE_CLIENT_ID` (and optional `GOOGLE_CLIENT_SECRET`) in the Render backend service environment settings.
3. Configure `VITE_GOOGLE_CLIENT_ID` in the Vercel project environment settings and trigger a fresh frontend build.
4. Either add production testers under **Test users** while in `Testing` status, or complete Google OAuth consent screen publishing when ready for open external access.
