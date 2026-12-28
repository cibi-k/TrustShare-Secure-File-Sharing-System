"""
Stage 4: Resend Transactional Email & Token Security Verification Suite.

Uses mocked resend.Emails.send against live FastAPI + PostgreSQL + AWS S3 to test:
1. NOT_CONFIGURED graceful posture & zero outbound email dispatch when API key missing.
2. CONFIGURED posture without ever leaking RESEND_API_KEY.
3. Registration verification email + SHA-256 non-plaintext DB storage + single-use & expiry.
4. Resend verification & provider failure handling with API key redaction in EmailDeliveryLog.
5. Password reset email + anti-enumeration + session revocation + security alert email.
6. Email endpoint rate limiting (429 Too Many Requests).
7. Share invitation, permission update, share revocation emails + opt-out preference independence.
8. Security alert bypass of opt-out on critical account password change.
"""

from datetime import datetime, timedelta, timezone
import hashlib
import io
import re
import uuid
from unittest.mock import patch
from urllib.parse import unquote

from fastapi.testclient import TestClient

from app.api.v1.endpoints import auth as auth_ep
from app.core.config import settings
from app.core.database import SessionLocal
from app.main import app
from app.models.audit import AuditLog
from app.models.email_log import EmailDeliveryLog
from app.models.email_token import EmailToken
from app.models.file import File
from app.models.notification import Notification
from app.models.permission import FilePermission
from app.models.refresh_token import RefreshToken
from app.models.security_event import SecurityEvent
from app.models.user import User
from app.services.detection_service import _upsert_security_event
from app.services.email_service import send_transactional_email

MOCK_RESEND_KEY = "re_test_mock_secret_key_99887766"
MOCK_EMAIL_FROM = "TrustShare <onboarding@resend.dev>"
ORIGIN_HDR = {"Origin": "http://localhost:5173", "X-TrustShare-CSRF": "1"}


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def _extract_token(html_body: str, route: str) -> str:
    m = re.search(rf"/{route}\?token=([A-Za-z0-9_\-%]+)", html_body or "")
    assert_true(m is not None, f"Could not extract {route} token from HTML body")
    return unquote(m.group(1))


def run_stage4_email_suite():
    client = TestClient(app)
    uid = uuid.uuid4().hex[:8]
    tracked_emails = []
    uploaded_file_ids = []

    try:
        # ------------------------------------------------------------------
        # 1. NOT_CONFIGURED Posture: No outbound emails sent, registration + in-app work
        # ------------------------------------------------------------------
        u_unconf_email = f"s4_unconf_{uid}@trustshare.io"
        pw = "Stage4EmailPass!2026"
        tracked_emails.append(u_unconf_email)

        with patch.object(settings, "RESEND_API_KEY", ""), patch(
            "app.services.email_service.resend.Emails.send"
        ) as mock_send_off:
            r_reg_off = client.post(
                "/api/v1/auth/register",
                json={"full_name": "Stage4 Unconf", "email": u_unconf_email, "password": pw, "role": "User"},
            )
            assert_true(r_reg_off.status_code == 201, f"[1] Register failed while unconfigured: {r_reg_off.text}")
            assert_true(mock_send_off.call_count == 0, "[1] Expected 0 Resend sends when RESEND_API_KEY missing")
            assert_true(r_reg_off.json().get("email_verified") is False, "[1] Expected email_verified=False")

            r_login_off = client.post("/api/v1/auth/login", json={"email": u_unconf_email, "password": pw}, headers=ORIGIN_HDR)
            assert_true(r_login_off.status_code == 200, f"[1] Local login broken: {r_login_off.text}")
            tok_off = r_login_off.json()["access_token"]

            r_status_off = client.get("/api/v1/notifications/delivery-status", headers={"Authorization": f"Bearer {tok_off}"})
            assert_true(r_status_off.status_code == 200, f"[1] Delivery status error: {r_status_off.text}")
            ds_off = r_status_off.json()
            assert_true(ds_off["in_app"]["status"] == "ACTIVE", "[1] In-app must stay ACTIVE")
            assert_true(ds_off["email"]["status"] == "NOT_CONFIGURED", f"[1] Expected NOT_CONFIGURED, got {ds_off['email']}")

            with SessionLocal() as db:
                skip_log = (
                    db.query(EmailDeliveryLog)
                    .filter(EmailDeliveryLog.recipient_email == u_unconf_email, EmailDeliveryLog.status == "SKIPPED_NOT_CONFIGURED")
                    .first()
                )
                assert_true(skip_log is not None, "[1] Expected SKIPPED_NOT_CONFIGURED EmailDeliveryLog row")

        # ------------------------------------------------------------------
        # 2 & 3. Configured Resend Mock: Verify Register -> SHA-256 Token -> Verify -> Replay/Expiry
        # ------------------------------------------------------------------
        with patch.object(settings, "RESEND_API_KEY", MOCK_RESEND_KEY), patch.object(
            settings, "EMAIL_FROM", MOCK_EMAIL_FROM
        ), patch.object(settings, "EMAIL_ENABLED", True):
            r_status_on = client.get("/api/v1/notifications/delivery-status", headers={"Authorization": f"Bearer {tok_off}"})
            assert_true(r_status_on.status_code == 200, "Delivery status failed")
            ds_on = r_status_on.json()
            assert_true(ds_on["email"]["status"] == "CONFIGURED", f"[2] Expected CONFIGURED, got {ds_on['email']}")
            assert_true(ds_on["email"]["sender_mode"] == "resend_onboarding_sandbox", "[2] Expected sandbox sender mode")
            assert_true(MOCK_RESEND_KEY not in r_status_on.text, "[2] API key leaked in status response!")

            u1_email = f"s4_u1_{uid}@trustshare.io"
            u2_email = f"s4_u2_{uid}@trustshare.io"
            tracked_emails.extend([u1_email, u2_email])

            captured_emails = []

            def fake_resend_send(params, options=None):
                captured_emails.append(params)
                return {"id": f"re_msg_{len(captured_emails)}"}

            with patch("app.services.email_service.resend.Emails.send", side_effect=fake_resend_send):
                r_reg1 = client.post(
                    "/api/v1/auth/register",
                    json={"full_name": "Stage4 <Owner>", "email": u1_email, "password": pw, "role": "User"},
                )
                assert_true(r_reg1.status_code == 201, f"[3] U1 reg failed: {r_reg1.text}")
                assert_true(len(captured_emails) == 1, f"[3] Expected 1 verification email, got {len(captured_emails)}")
                verify_email_payload = captured_emails[-1]
                assert_true(verify_email_payload["to"] == [u1_email], "[3] Recipient mismatch")
                assert_true("TrustShare Vault" in verify_email_payload["html"] and "#166534" in verify_email_payload["html"], "[3] Missing TrustShare template styling")
                assert_true("&lt;Owner&gt;" in verify_email_payload["html"], "[3] HTML escaping failed for display name")

                raw_verify_token = _extract_token(verify_email_payload["html"], "verify-email")
                expected_hash = hashlib.sha256(raw_verify_token.encode("utf-8")).hexdigest()
                with SessionLocal() as db:
                    et = db.query(EmailToken).filter(EmailToken.token_hash == expected_hash).first()
                    assert_true(et is not None and et.purpose == "email_verification", "[3] Hashed verification token missing in DB")
                    assert_true(et.token_hash != raw_verify_token, "[3] Token must be hashed in DB, not plaintext")

                # Verify once -> 200
                r_ver = client.post("/api/v1/auth/verify-email", json={"token": raw_verify_token})
                assert_true(r_ver.status_code == 200 and r_ver.json()["email_verified"] is True, f"[3] Verify failed: {r_ver.text}")

                # Replay same verification token -> 400
                r_ver_replay = client.post("/api/v1/auth/verify-email", json={"token": raw_verify_token})
                assert_true(r_ver_replay.status_code == 400, f"[3] Expected 400 on token replay, got {r_ver_replay.status_code}")

                # Invalid token -> 400
                r_ver_bad = client.post("/api/v1/auth/verify-email", json={"token": "completely_invalid_token_1234567890"})
                assert_true(r_ver_bad.status_code == 400, f"[3] Expected 400 on invalid token, got {r_ver_bad.status_code}")

                # Resend rejected once verified -> 400
                u1_login = client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw}, headers=ORIGIN_HDR)
                assert_true(u1_login.status_code == 200, "U1 login failed")
                u1_tok = u1_login.json()["access_token"]
                u1_hdr = {"Authorization": f"Bearer {u1_tok}"}
                assert_true(u1_login.json()["user"]["email_verified"] is True, "[3] UserResponse missing email_verified=True")
                r_resend_done = client.post("/api/v1/auth/resend-verification", headers=u1_hdr)
                assert_true(r_resend_done.status_code == 400, "[3] Verified user resend should return 400")

                # Expired verification token check on unverified account (u_unconf_email)
                r_resend_exp = client.post("/api/v1/auth/resend-verification", headers={"Authorization": f"Bearer {tok_off}"})
                assert_true(r_resend_exp.status_code == 200 and r_resend_exp.json()["delivery"]["sent"] is True, f"[3] Resend failed: {r_resend_exp.text}")
                exp_tok_raw = _extract_token(captured_emails[-1]["html"], "verify-email")
                exp_hash = hashlib.sha256(exp_tok_raw.encode("utf-8")).hexdigest()
                with SessionLocal() as db:
                    row_exp = db.query(EmailToken).filter(EmailToken.token_hash == exp_hash).first()
                    row_exp.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
                    db.add(row_exp)
                    db.commit()
                r_ver_exp = client.post("/api/v1/auth/verify-email", json={"token": exp_tok_raw})
                assert_true(r_ver_exp.status_code == 400 and "expired" in r_ver_exp.text.lower(), f"[3] Expected 400 expired, got {r_ver_exp.text}")

            # ------------------------------------------------------------------
            # 4. Provider Failure Handling & Key Redaction
            # ------------------------------------------------------------------
            with patch("app.services.email_service.resend.Emails.send", side_effect=RuntimeError(f"403 key error {MOCK_RESEND_KEY}")):
                r_fail_send = client.post("/api/v1/auth/resend-verification", headers={"Authorization": f"Bearer {tok_off}"})
                assert_true(r_fail_send.status_code == 200, f"[4] Expected graceful handling on provider failure, got {r_fail_send.status_code}")
                assert_true(r_fail_send.json()["delivery"]["sent"] is False and r_fail_send.json()["delivery"]["status"] == "FAILED", "[4] Expected FAILED delivery status")
                assert_true(MOCK_RESEND_KEY not in r_fail_send.text, "[4] Secret leaked in API response!")
                with SessionLocal() as db:
                    fail_log = (
                        db.query(EmailDeliveryLog)
                        .filter(EmailDeliveryLog.recipient_email == u_unconf_email, EmailDeliveryLog.status == "FAILED")
                        .order_by(EmailDeliveryLog.created_at.desc())
                        .first()
                    )
                    assert_true(fail_log is not None, "[4] Expected FAILED delivery log row")
                    assert_true(MOCK_RESEND_KEY not in (fail_log.error_message or ""), "[4] Secret leaked in EmailDeliveryLog.error_message!")
                    assert_true("[REDACTED]" in (fail_log.error_message or ""), "[4] Expected key redaction placeholder in error_message")

            # ------------------------------------------------------------------
            # 5. Forgot Password Anti-Enumeration + Single-Use Reset + Session Revocation
            # ------------------------------------------------------------------
            with patch("app.services.email_service.resend.Emails.send", side_effect=fake_resend_send):
                r_fp_unknown = client.post("/api/v1/auth/forgot-password", json={"email": f"nonexistent_{uid}@example.com"})
                r_fp_known = client.post("/api/v1/auth/forgot-password", json={"email": u1_email})
                assert_true(r_fp_unknown.status_code == 200 and r_fp_known.status_code == 200, "[5] Forgot password status mismatch")
                assert_true(r_fp_unknown.json() == r_fp_known.json(), "[5] Email enumeration risk: responses differed!")

                reset_mail = captured_emails[-1]
                assert_true(reset_mail["to"] == [u1_email] and "Reset your TrustShare password" in reset_mail["subject"], "[5] Reset email missing")
                raw_reset_token = _extract_token(reset_mail["html"], "reset-password")

                # Login before reset to confirm active refresh session gets revoked
                r_pre_reset_login = client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw}, headers=ORIGIN_HDR)
                pre_refresh_cookie = r_pre_reset_login.cookies.get(settings.REFRESH_COOKIE_NAME)
                assert_true(bool(pre_refresh_cookie), "[5] Missing refresh cookie")

                new_pw = "Stage4NewStrongPass!999"
                r_reset = client.post("/api/v1/auth/reset-password", json={"token": raw_reset_token, "new_password": new_pw})
                assert_true(r_reset.status_code == 200, f"[5] Reset password failed: {r_reset.text}")
                assert_true(captured_emails[-1]["email_type"] if "email_type" in captured_emails[-1] else "Security Alert" in captured_emails[-1]["subject"], "[5] Security alert email missing after reset")

                # Old refresh cookie must fail -> 401
                client.cookies.set(settings.REFRESH_COOKIE_NAME, pre_refresh_cookie)
                r_revoked_ref = client.post("/api/v1/auth/refresh", headers=ORIGIN_HDR)
                assert_true(r_revoked_ref.status_code == 401, f"[5] Old refresh session survived reset: {r_revoked_ref.status_code}")
                client.cookies.clear()

                # Replay reset token -> 400
                r_reset_replay = client.post("/api/v1/auth/reset-password", json={"token": raw_reset_token, "new_password": "AnotherPassword!888"})
                assert_true(r_reset_replay.status_code == 400, "[5] Reset token replay must return 400")

                # Old password fails, new password works
                assert_true(client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw}).status_code == 401, "[5] Old password still valid")
                r_u1_new = client.post("/api/v1/auth/login", json={"email": u1_email, "password": new_pw}, headers=ORIGIN_HDR)
                assert_true(r_u1_new.status_code == 200, "[5] New password login failed")
                u1_tok = r_u1_new.json()["access_token"]
                u1_hdr = {"Authorization": f"Bearer {u1_tok}"}

            # ------------------------------------------------------------------
            # 6. Rate Limiting on Password Reset (429 Too Many Requests)
            # ------------------------------------------------------------------
            with patch("app.services.email_service.resend.Emails.send", side_effect=fake_resend_send):
                codes = [
                    client.post("/api/v1/auth/forgot-password", json={"email": f"rl_{uid}@example.com"}).status_code
                    for _ in range(settings.EMAIL_RATE_LIMIT_MAX_ATTEMPTS + 1)
                ]
                assert_true(429 in codes, f"[6] Expected 429 rate limit, got codes={codes}")

            # ------------------------------------------------------------------
            # 7 & 8. Share Invite, Permission Update, Revocation, Preferences Opt-Out & Password Alert
            # ------------------------------------------------------------------
            with patch("app.services.email_service.resend.Emails.send", side_effect=fake_resend_send):
                r_reg2 = client.post(
                    "/api/v1/auth/register",
                    json={"full_name": "Stage4 Recipient", "email": u2_email, "password": pw, "role": "User"},
                )
                assert_true(r_reg2.status_code == 201, "U2 reg failed")
                r_u2_log = client.post("/api/v1/auth/login", json={"email": u2_email, "password": pw}, headers=ORIGIN_HDR)
                u2_hdr = {"Authorization": f"Bearer {r_u2_log.json()['access_token']}"}
                u2_id = r_u2_log.json()["user"]["id"]

                # Upload small text file
                r_up = client.post(
                    "/api/v1/files/upload",
                    headers=u1_hdr,
                    files={"file": (f"s4_doc_{uid}.txt", io.BytesIO(b"Stage 4 encrypted email verification payload"), "text/plain")},
                )
                assert_true(r_up.status_code == 201, f"[7] Upload failed: {r_up.text}")
                fid = r_up.json()["id"]
                uploaded_file_ids.append((fid, u1_hdr))

                before_cnt = len(captured_emails)
                r_sh = client.post(
                    f"/api/v1/files/{fid}/share",
                    headers=u1_hdr,
                    json={"shared_with_email": u2_email, "access_level": "viewer", "expires_in_hours": 12},
                )
                assert_true(r_sh.status_code == 200, f"[7] Share failed: {r_sh.text}")
                assert_true(len(captured_emails) == before_cnt + 1, "[7] Share invitation email not sent")
                assert_true(captured_emails[-1]["to"] == [u2_email] and "shared" in captured_emails[-1]["subject"].lower(), "[7] Invalid share invite email")

                # Lookup permission id cleanly to test PATCH & DELETE
                with SessionLocal() as db:
                    perm = db.query(FilePermission).filter(FilePermission.file_id == fid, FilePermission.shared_with_user_id == u2_id).first()
                    assert_true(perm is not None, "[7] Missing FilePermission")
                    perm_id = perm.id

                r_patch_perm = client.patch(
                    f"/api/v1/files/{fid}/shares/{perm_id}",
                    headers=u1_hdr,
                    json={"access_level": "editor"},
                )
                assert_true(r_patch_perm.status_code == 200, f"[7] Permission update failed: {r_patch_perm.text}")
                assert_true("Permission update" in captured_emails[-1]["subject"], "[7] Permission update email missing")

                r_rev_perm = client.delete(f"/api/v1/files/shares/{perm_id}", headers=u1_hdr)
                assert_true(r_rev_perm.status_code == 200, f"[7] Share revoke failed: {r_rev_perm.text}")
                assert_true("Permission update" in captured_emails[-1]["subject"] and "revoked" in captured_emails[-1]["html"].lower(), "[7] Revocation email missing")

                # U2 opts out of optional notification emails
                r_opt = client.patch(
                    "/api/v1/auth/email-preferences",
                    headers=u2_hdr,
                    json={"email_notifications_enabled": False},
                )
                assert_true(r_opt.status_code == 200 and r_opt.json()["email_notifications_enabled"] is False, "[7] Preference opt-out failed")

                before_opt = len(captured_emails)
                r_sh2 = client.post(
                    f"/api/v1/files/{fid}/share",
                    headers=u1_hdr,
                    json={"shared_with_email": u2_email, "access_level": "viewer"},
                )
                assert_true(r_sh2.status_code == 200, "Second share failed")
                assert_true(len(captured_emails) == before_opt, "[7] Opted-out user should not receive optional share email")
                with SessionLocal() as db:
                    in_app_count = db.query(Notification).filter(Notification.recipient_user_id == u2_id, Notification.notification_type == "FILE_SHARED").count()
                    assert_true(in_app_count >= 2, "[7] In-app notifications must keep working independently of email opt-out!")

                # Critical security alert email on password change bypasses optional opt-out
                before_sec = len(captured_emails)
                r_pw_chg = client.post(
                    "/api/v1/auth/change-password",
                    headers=u2_hdr,
                    json={"current_password": pw, "new_password": "Stage4ChangedPass!555"},
                )
                assert_true(r_pw_chg.status_code == 200, f"[8] Change password failed: {r_pw_chg.text}")
                assert_true(len(captured_emails) == before_sec + 1 and "Security Alert" in captured_emails[-1]["subject"], "[8] Critical security alert email missed")

                # --------------------------------------------------------------
                # 9. Security Detection Severity Rules (LOW/MEDIUM/HIGH vs CRITICAL opt-out bypass)
                # --------------------------------------------------------------
                u1_id = r_u1_new.json()["user"]["id"]
                with SessionLocal() as db:
                    # 9a. CRITICAL with notifications ENABLED (u1 has notifications enabled) -> sends email + in-app
                    before_c_on = len(captured_emails)
                    _upsert_security_event(
                        db,
                        event_type="S4_CRIT_ON",
                        severity="CRITICAL",
                        dedup_key=f"S4_CRIT_ON_{uid}",
                        description="Critical alert while notifications enabled",
                        detection_reason="Unit check",
                        user_id=u1_id,
                        username=u1_email,
                        resource="s4_crit_on",
                    )
                    assert_true(len(captured_emails) == before_c_on + 1, "[9a] CRITICAL with prefs ON should send email")

                    # 9b. LOW, MEDIUM, HIGH with notifications DISABLED (u2 opted out) -> skip email, keep in-app
                    before_opt_alerts = len(captured_emails)
                    for sev in ("LOW", "MEDIUM", "HIGH"):
                        _upsert_security_event(
                            db,
                            event_type=f"S4_{sev}_OFF",
                            severity=sev,
                            dedup_key=f"S4_{sev}_OFF_{uid}",
                            description=f"{sev} alert while notifications disabled",
                            detection_reason="Unit check",
                            user_id=u2_id,
                            username=u2_email,
                            resource=f"s4_{sev.lower()}_off",
                        )
                    assert_true(len(captured_emails) == before_opt_alerts, "[9b] LOW/MEDIUM/HIGH must respect email opt-out")
                    in_app_opt_alerts = (
                        db.query(Notification)
                        .filter(
                            Notification.recipient_user_id == u2_id,
                            Notification.resource.in_(["s4_low_off", "s4_medium_off", "s4_high_off"]),
                        )
                        .count()
                    )
                    assert_true(in_app_opt_alerts == 3, f"[9b] Expected 3 in-app notifications while opted out, got {in_app_opt_alerts}")

                    # 9c. CRITICAL with notifications DISABLED (u2 opted out) -> bypasses opt-out + keeps in-app
                    _upsert_security_event(
                        db,
                        event_type="S4_CRIT_OFF",
                        severity="CRITICAL",
                        dedup_key=f"S4_CRIT_OFF_{uid}",
                        description="Critical alert while notifications disabled",
                        detection_reason="Unit check bypass",
                        user_id=u2_id,
                        username=u2_email,
                        resource="s4_crit_off",
                    )
                    assert_true(
                        len(captured_emails) == before_opt_alerts + 1 and captured_emails[-1]["to"] == [u2_email],
                        "[9c] CRITICAL detection must bypass optional email opt-out",
                    )
                    crit_in_app = (
                        db.query(Notification)
                        .filter(Notification.recipient_user_id == u2_id, Notification.resource == "s4_crit_off")
                        .first()
                    )
                    assert_true(crit_in_app is not None, "[9c] CRITICAL in-app notification missing")

            # ------------------------------------------------------------------
            # 10. DISABLED vs NOT_CONFIGURED EmailDeliveryLog Distinction
            # ------------------------------------------------------------------
            with patch.object(settings, "EMAIL_ENABLED", False):
                res_dis = send_transactional_email(
                    None,
                    recipient_email=u1_email,
                    recipient_user_id=u1_id,
                    email_type="S4_DISABLED_TEST",
                    subject="Disabled Flag Check",
                    html_body="<p>disabled</p>",
                    text_body="disabled",
                )
                assert_true(res_dis["sent"] is False and res_dis["status"] == "SKIPPED_DISABLED", f"[10] Expected SKIPPED_DISABLED return, got {res_dis}")
                with SessionLocal() as db:
                    dis_row = (
                        db.query(EmailDeliveryLog)
                        .filter(EmailDeliveryLog.recipient_email == u1_email, EmailDeliveryLog.email_type == "S4_DISABLED_TEST")
                        .order_by(EmailDeliveryLog.created_at.desc())
                        .first()
                    )
                    assert_true(dis_row is not None and dis_row.status == "SKIPPED_DISABLED", f"[10] Expected SKIPPED_DISABLED log row, got {getattr(dis_row, 'status', None)}")

            with patch.object(settings, "RESEND_API_KEY", ""):
                res_missing = send_transactional_email(
                    None,
                    recipient_email=u1_email,
                    recipient_user_id=u1_id,
                    email_type="S4_MISSING_KEY_TEST",
                    subject="Missing Key Check",
                    html_body="<p>missing</p>",
                    text_body="missing",
                )
                assert_true(res_missing["sent"] is False and res_missing["status"] == "NOT_CONFIGURED", f"[10] Expected NOT_CONFIGURED return, got {res_missing}")
                with SessionLocal() as db:
                    miss_row = (
                        db.query(EmailDeliveryLog)
                        .filter(EmailDeliveryLog.recipient_email == u1_email, EmailDeliveryLog.email_type == "S4_MISSING_KEY_TEST")
                        .order_by(EmailDeliveryLog.created_at.desc())
                        .first()
                    )
                    assert_true(miss_row is not None and miss_row.status == "SKIPPED_NOT_CONFIGURED", f"[10] Expected SKIPPED_NOT_CONFIGURED log row, got {getattr(miss_row, 'status', None)}")

        # ------------------------------------------------------------------
        # 11. Trusted Proxy Header Hardening (Never Trust Arbitrary X-Forwarded-For)
        # ------------------------------------------------------------------
        from types import SimpleNamespace
        from app.core.security import get_trusted_client_ip

        untrusted_req = SimpleNamespace(
            client=SimpleNamespace(host="203.0.113.55"),
            headers={"x-forwarded-for": "1.2.3.4"},
        )
        assert_true(get_trusted_client_ip(untrusted_req) == "203.0.113.55", "[11] Spoofed X-Forwarded-For accepted from untrusted peer!")

        with patch.object(settings, "TRUSTED_PROXY_IPS", "127.0.0.1/32,10.0.0.0/8"):
            proxied_req = SimpleNamespace(
                client=SimpleNamespace(host="10.0.1.9"),
                headers={"x-forwarded-for": "9.9.9.9, 198.51.100.42, 10.0.1.2"},
            )
            assert_true(get_trusted_client_ip(proxied_req) == "198.51.100.42", "[11] Right-to-left trusted proxy hop check failed!")

        # ------------------------------------------------------------------
        # 12. Production vs Local Email URL Resolution & Reset Token Log Safety
        # ------------------------------------------------------------------
        with patch.object(settings, "ENVIRONMENT", "development"), \
             patch.object(settings, "PUBLIC_APP_URL", ""), \
             patch.object(settings, "FRONTEND_URL", ""):
            assert_true(
                settings.resolved_app_url == "http://localhost:5173",
                f"[12] Expected dev fallback http://localhost:5173, got {settings.resolved_app_url}",
            )

        with auth_ep._rate_lock:
            auth_ep._email_action_attempts.clear()

        with patch.object(settings, "ENVIRONMENT", "production"), \
             patch.object(settings, "PUBLIC_APP_URL", "http://localhost:5173"), \
             patch.object(settings, "FRONTEND_URL", ""):
            assert_true(
                settings.resolved_app_url == "https://trustshare-cibik.vercel.app",
                f"[12] Production must never emit localhost even if env has localhost, got {settings.resolved_app_url}",
            )

        with auth_ep._rate_lock:
            auth_ep._email_action_attempts.clear()

        with patch.object(settings, "ENVIRONMENT", "production"), \
             patch.object(settings, "PUBLIC_APP_URL", "https://trustshare-cibik.vercel.app"), \
             patch.object(settings, "FRONTEND_URL", ""), \
             patch.object(settings, "EMAIL_ENABLED", True), \
             patch.object(settings, "RESEND_API_KEY", "re_test_mock_key"), \
             patch.object(settings, "EMAIL_FROM", "TrustShare <onboarding@resend.dev>"), \
             patch("app.services.email_service.resend.Emails.send", return_value={"id": "msg_prod_reset_01"}) as mock_prod_send:
            prod_emails = []
            mock_prod_send.side_effect = lambda params: (prod_emails.append(params) or {"id": "msg_prod_reset_01"})
            r_prod_reset = client.post("/api/v1/auth/forgot-password", json={"email": u1_email})
            assert_true(r_prod_reset.status_code == 200, f"[12] Prod forgot-password failed: {r_prod_reset.text}")
            assert_true(len(prod_emails) == 1, "[12] Expected 1 production reset email")
            reset_html = prod_emails[0]["html"]
            reset_text = prod_emails[0]["text"]
            assert_true(
                "https://trustshare-cibik.vercel.app/reset-password?token=" in reset_html
                and "https://trustshare-cibik.vercel.app/reset-password?token=" in reset_text,
                f"[12] Production reset link missing https://trustshare-cibik.vercel.app/reset-password?token=: {reset_text}",
            )
            assert_true(
                "localhost" not in reset_html and "localhost" not in reset_text,
                "[12] Production reset email still contains localhost!",
            )
            with SessionLocal() as db:
                recent_audits = db.query(AuditLog).filter(AuditLog.user_id == u1_id).all()
                recent_logs = db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_user_id == u1_id).all()
                for row in recent_audits:
                    assert_true("token=" not in (row.details or ""), "[12] Reset token leaked into AuditLog details!")
                for row in recent_logs:
                    assert_true("token=" not in (row.error_message or "") and "token=" not in (row.subject or ""), "[12] Reset token leaked into EmailDeliveryLog!")

        print("ALL STAGE 4 EMAIL INTEGRATION & TOKEN SECURITY TESTS (MOCKED RESEND API) PASSED!", flush=True)
    finally:
        with auth_ep._rate_lock:
            auth_ep._email_action_attempts.clear()
        for fid, hdr in uploaded_file_ids:
            try:
                client.delete(f"/api/v1/files/{fid}", params={"permanent": "true"}, headers=hdr)
            except Exception:
                pass
        with SessionLocal() as db:
            rows = db.query(User).filter(User.email.in_(tracked_emails)).all()
            ids = [u.id for u in rows]
            if ids:
                db.query(EmailToken).filter(EmailToken.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_user_id.in_(ids)).delete(synchronize_session=False)
                db.query(RefreshToken).filter(RefreshToken.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(Notification).filter(Notification.recipient_user_id.in_(ids)).delete(synchronize_session=False)
                db.query(AuditLog).filter(AuditLog.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(SecurityEvent).filter(SecurityEvent.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(FilePermission).filter(FilePermission.created_by_user_id.in_(ids)).delete(synchronize_session=False)
                db.query(File).filter(File.owner_id.in_(ids)).delete(synchronize_session=False)
            db.query(Notification).filter(
                Notification.resource.in_(["s4_crit_on", "s4_low_off", "s4_medium_off", "s4_high_off", "s4_crit_off"])
            ).delete(synchronize_session=False)
            db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_email.in_(tracked_emails)).delete(synchronize_session=False)
            db.query(User).filter(User.email.in_(tracked_emails)).delete(synchronize_session=False)
            db.commit()


if __name__ == "__main__":
    run_stage4_email_suite()
