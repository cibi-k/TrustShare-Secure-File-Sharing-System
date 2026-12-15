# TrustShare — Stage 4 Email Integration Guide (Resend)

This guide documents transactional email delivery, SHA-256 hashed verification/reset tokens, responsive TrustShare-branded HTML templates, and production DNS domain verification using **Resend**.

---

## 1. Environment Variables & Initial Sandbox Configuration

Configure email settings strictly via **backend environment variables** (`backend/.env` locally or Render environment settings in production). Never expose `RESEND_API_KEY` to `frontend/`, API responses, logs, or source control.

```env
RESEND_API_KEY=re_your_api_key_here
EMAIL_FROM=TrustShare <onboarding@resend.dev>
EMAIL_ENABLED=true
PUBLIC_APP_URL=http://localhost:5173
EMAIL_VERIFICATION_EXPIRE_HOURS=24
PASSWORD_RESET_EXPIRE_MINUTES=30
EMAIL_RATE_LIMIT_MAX_ATTEMPTS=5
EMAIL_RATE_LIMIT_WINDOW_SECONDS=300
```

### Resend Sandbox Restrictions (`onboarding@resend.dev`)
- Before verifying a custom domain, `onboarding@resend.dev` operates under Resend's sandbox rules:
  - Outbound emails are only deliverable to the email address registered on your own Resend account unless a verified custom domain is attached.
- When `RESEND_API_KEY` or `EMAIL_FROM` is omitted, or `EMAIL_ENABLED=false`, TrustShare does **not** attempt external email sends. `GET /api/v1/notifications/delivery-status` returns `NOT_CONFIGURED` (or `DISABLED`), delivery logs record `SKIPPED_NOT_CONFIGURED`, and all PostgreSQL in-app notifications continue operating independently.

---

## 2. Database Tables & Token Security

Alembic revision `d7f3c9e1a204` adds:
- `users.email_verified` (`Boolean`, default `false`; automatically set `true` for verified Google OAuth users)
- `users.email_verified_at` (`DateTime(timezone=True)`, nullable)
- `users.email_notifications_enabled` (`Boolean`, default `true`)
- `email_tokens`:
  - Stores **only** `token_hash = SHA-256(raw_token)` (`unique`, indexed) alongside `purpose` (`email_verification` | `password_reset`), `expires_at`, and `used_at`.
  - Plaintext tokens are **never stored** in the database or written to logs.
  - Prior unused tokens for the same `(user_id, purpose)` are invalidated whenever a new token is issued.
  - Consumption validates expiration and atomically claims `used_at IS NULL` so replayed or concurrent requests fail safely.
- `email_delivery_logs`:
  - Records `SENT`, `FAILED`, or `SKIPPED_NOT_CONFIGURED` outcomes, Resend `provider_message_id`, and sanitized error text (`RESEND_API_KEY` redacted if echoed).

---

## 3. Supported Workflows & Endpoints

| Workflow | Endpoint / Trigger | Security Controls |
|---|---|---|
| Account Verification | Auto-sent on `POST /api/v1/auth/register`; resend via `POST /api/v1/auth/resend-verification`; confirm via `POST /api/v1/auth/verify-email` | 24h TTL, SHA-256 hashed, single-use, per-IP/user rate limiting |
| Password Reset | `POST /api/v1/auth/forgot-password` → `POST /api/v1/auth/reset-password` | Generic 200 response prevents email enumeration; 30m TTL, single-use token, revokes all active refresh sessions & clears refresh cookie |
| Share Invitations | `POST /api/v1/files/{file_id}/share` (when `shared_with_email` set) | HTML-escaped metadata, respects `email_notifications_enabled` |
| Permission Updates & Revocations | `PATCH /api/v1/files/{file_id}/shares/{permission_id}` & `DELETE /api/v1/files/shares/{permission_id}` | Notifies recipient cleanly without exposing raw encryption/storage details |
| Security Alerts | Password change/reset, Google link/unlink, admin status/governance changes, `MEDIUM`/`HIGH`/`CRITICAL` detections | High-priority security changes bypass optional alert opt-out |
| Notification Preferences | `PATCH /api/v1/auth/email-preferences` | Lets authenticated users toggle non-mandatory share/alert emails |

---

## 4. Production Custom Domain Verification (Resend DNS)

1. In the **Resend Dashboard → Domains**, add your sending domain (e.g., `mail.yourdomain.com`).
2. Add the **SPF (`TXT`)**, **DKIM (`TXT`)**, and **MX** DNS records provided by Resend at your DNS provider.
3. Once Resend marks the domain **Verified**, update production environment variables:
   ```env
   EMAIL_FROM=TrustShare <noreply@mail.yourdomain.com>
   PUBLIC_APP_URL=https://your-vercel-app.vercel.app
   ```
4. Never commit `.env` secrets to Git (`render.yaml` keeps `RESEND_API_KEY` and `EMAIL_FROM` as `sync: false`).

---

## 5. Testing

Run the Stage 4 mocked Resend suite against the local backend + PostgreSQL:

```powershell
cd C:\Users\kcibi\.gemini\antigravity\scratch\trustshare\backend
python test_stage4_email_integration.py
```

This tests delivery success, Resend provider failures, `NOT_CONFIGURED` graceful fallback, SHA-256 non-plaintext token persistence, expiration, single-use replay prevention, invalid tokens, forgot-password anti-enumeration, rate limiting (`429`), share invitation/permission emails, and email preference toggles cleanly.
