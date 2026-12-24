"""
Stage 3: Google OAuth 2.0 / OIDC Integration Test Suite (Mocked Google Token Verification).

Tests all 17 required backend security and session behaviors using FastAPI TestClient
against the live PostgreSQL database with mocked google.oauth2.id_token verification.
"""

import time
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient
from jose import jwt

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.main import app
from app.models.audit import AuditLog
from app.models.notification import Notification
from app.models.organization import Organization, OrganizationMember
from app.models.refresh_token import RefreshToken
from app.models.revoked_token import RevokedToken
from app.models.security_event import SecurityEvent
from app.models.user import User

TEST_GOOGLE_CLIENT_ID = "test-stage3-client-12345.apps.googleusercontent.com"
CSRF_HEADERS = {"Origin": "http://localhost:5173"}
PATCH_VERIFY = "app.services.google_oauth_service.google_id_token.verify_oauth2_token"


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def issue_challenge(client: TestClient, tracked_jtis: list) -> dict:
    res = client.get("/api/v1/auth/google/challenge")
    assert_true(res.status_code == 200, f"Challenge endpoint failed: {res.text}")
    data = res.json()
    assert_true(data.get("configured") is True, "Expected challenge.configured == True when GOOGLE_CLIENT_ID is patched")
    assert_true(bool(data.get("state")) and bool(data.get("nonce")) and bool(data.get("challenge_token")), "Incomplete challenge payload")
    payload = jwt.get_unverified_claims(data["challenge_token"])
    if payload.get("jti"):
        tracked_jtis.append(payload["jti"])
    return data


def make_claims(challenge: dict, *, sub: str, email: str, email_verified=True, iss="https://accounts.google.com", aud=TEST_GOOGLE_CLIENT_ID, exp_offset=3600, nonce=None) -> dict:
    return {
        "sub": sub,
        "email": email,
        "email_verified": email_verified,
        "iss": iss,
        "aud": aud,
        "exp": int(time.time()) + exp_offset,
        "nonce": challenge["nonce"] if nonce is None else nonce,
        "name": f"Google {email.split('@')[0]}",
    }


def mock_cred(tag: str) -> str:
    return f"mock.google.id.token.{tag}.000000000000"


def run_stage3_google_oauth_suite():
    client = TestClient(app)
    uid = uuid.uuid4().hex[:8]
    tracked_emails = []
    tracked_revoked_jtis = []

    try:
        with patch.object(settings, "GOOGLE_CLIENT_ID", TEST_GOOGLE_CLIENT_ID):
            # ------------------------------------------------------------------
            # 1 & 13. Valid Google ID token (new signup as User) + Cookie Issuance
            # ------------------------------------------------------------------
            g1_email = f"s3_g1_{uid}@gmail.com"
            g1_sub = f"sub_g1_{uid}"
            tracked_emails.append(g1_email)

            ch1 = issue_challenge(client, tracked_revoked_jtis)
            claims1 = make_claims(ch1, sub=g1_sub, email=g1_email)
            with patch(PATCH_VERIFY, return_value=claims1):
                r1 = client.post(
                    "/api/v1/auth/google",
                    json={"credential": mock_cred("g1"), "state": ch1["state"], "challenge_token": ch1["challenge_token"]},
                    headers=CSRF_HEADERS,
                )
            assert_true(r1.status_code == 200, f"[1] Valid Google login failed: {r1.status_code} {r1.text}")
            j1 = r1.json()
            assert_true("refresh_token" not in j1, "[13] refresh_token leaked in JSON body")
            set_cookie_1 = r1.headers.get("set-cookie", "")
            assert_true("HttpOnly" in set_cookie_1 and "Path=/api/v1/auth" in set_cookie_1, f"[13] Invalid refresh cookie: {set_cookie_1}")
            g1_refresh_cookie = r1.cookies.get(settings.REFRESH_COOKIE_NAME)
            assert_true(bool(g1_refresh_cookie), "[13] Refresh cookie missing")
            assert_true(j1["user"]["role"] == "User", f"[1] Expected User role, got {j1['user']['role']}")
            assert_true(j1["user"]["auth_provider"] == "google", f"[1] Expected auth_provider=google, got {j1['user']['auth_provider']}")
            assert_true(j1["user"]["google_linked"] is True and j1["user"]["has_password"] is False, "[1] Invalid link/password flags")

            # Local password login must reject passwordless Google user
            r_pw_fail = client.post("/api/v1/auth/login", json={"email": g1_email, "password": "SomeRandomPassword123!"})
            assert_true(r_pw_fail.status_code == 401, f"[1] Expected 401 on local password login for Google-only user, got {r_pw_fail.status_code}")

            # ------------------------------------------------------------------
            # 14. Refresh-Token Rotation after Google Login + Reuse Detection
            # ------------------------------------------------------------------
            client.cookies.set(settings.REFRESH_COOKIE_NAME, g1_refresh_cookie)
            r_rot = client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
            assert_true(r_rot.status_code == 200, f"[14] Refresh rotation failed: {r_rot.status_code} {r_rot.text}")
            rotated_cookie = r_rot.cookies.get(settings.REFRESH_COOKIE_NAME)
            assert_true(bool(rotated_cookie) and rotated_cookie != g1_refresh_cookie, "[14] Refresh token did not rotate")

            # Replay of consumed token triggers family revocation
            client.cookies.set(settings.REFRESH_COOKIE_NAME, g1_refresh_cookie)
            r_reuse = client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
            assert_true(r_reuse.status_code == 401, f"[14] Expected 401 on refresh token reuse, got {r_reuse.status_code}")
            client.cookies.set(settings.REFRESH_COOKIE_NAME, rotated_cookie)
            r_family_revoked = client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
            assert_true(r_family_revoked.status_code == 401, "[14] Family revocation failed after token reuse")

            # ------------------------------------------------------------------
            # 15. Logout & Token Revocation after Google Login
            # ------------------------------------------------------------------
            ch1_re = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch1_re, sub=g1_sub, email=g1_email)):
                r1_re = client.post(
                    "/api/v1/auth/google",
                    json={"credential": mock_cred("g1.relogin"), "state": ch1_re["state"], "challenge_token": ch1_re["challenge_token"]},
                    headers=CSRF_HEADERS,
                )
            assert_true(r1_re.status_code == 200, f"[15] Google re-login failed: {r1_re.text}")
            acc_tok = r1_re.json()["access_token"]
            ref_tok = r1_re.cookies.get(settings.REFRESH_COOKIE_NAME)
            client.cookies.set(settings.REFRESH_COOKIE_NAME, ref_tok)
            r_logout = client.post("/api/v1/auth/logout", headers={**CSRF_HEADERS, "Authorization": f"Bearer {acc_tok}"})
            assert_true(r_logout.status_code == 200, f"[15] Logout failed: {r_logout.status_code}")
            r_me_after = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {acc_tok}"})
            assert_true(r_me_after.status_code == 401, f"[15] Access token still valid after logout: {r_me_after.status_code}")
            client.cookies.set(settings.REFRESH_COOKIE_NAME, ref_tok)
            r_ref_after = client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
            assert_true(r_ref_after.status_code == 401, f"[15] Refresh token still valid after logout: {r_ref_after.status_code}")
            client.cookies.clear()

            # ------------------------------------------------------------------
            # 2, 3, 4, 5, 6, 7 & 17. Token Verification Failures & Challenge Replay
            # ------------------------------------------------------------------
            # 2. Invalid signature
            ch_sig = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, side_effect=ValueError("Wrong signature")):
                r_sig = client.post("/api/v1/auth/google", json={"credential": mock_cred("bad.sig"), "state": ch_sig["state"], "challenge_token": ch_sig["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_sig.status_code == 401, f"[2] Expected 401 for invalid signature, got {r_sig.status_code}")

            # 3. Expired token (claim exp in past)
            ch_exp = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_exp, sub=g1_sub, email=g1_email, exp_offset=-120)):
                r_exp = client.post("/api/v1/auth/google", json={"credential": mock_cred("expired"), "state": ch_exp["state"], "challenge_token": ch_exp["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_exp.status_code == 401, f"[3] Expected 401 for expired token, got {r_exp.status_code}")

            # 4. Wrong audience
            ch_aud = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_aud, sub=g1_sub, email=g1_email, aud="other-app.apps.googleusercontent.com")):
                r_aud = client.post("/api/v1/auth/google", json={"credential": mock_cred("wrong.aud"), "state": ch_aud["state"], "challenge_token": ch_aud["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_aud.status_code == 401, f"[4] Expected 401 for wrong audience, got {r_aud.status_code}")

            # 5. Wrong issuer
            ch_iss = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_iss, sub=g1_sub, email=g1_email, iss="https://evil-idp.example.com")):
                r_iss = client.post("/api/v1/auth/google", json={"credential": mock_cred("wrong.iss"), "state": ch_iss["state"], "challenge_token": ch_iss["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_iss.status_code == 401, f"[5] Expected 401 for wrong issuer, got {r_iss.status_code}")

            # 6. Unverified email (False AND non-boolean string)
            for ev in (False, "true"):
                ch_ev = issue_challenge(client, tracked_revoked_jtis)
                with patch(PATCH_VERIFY, return_value=make_claims(ch_ev, sub=g1_sub, email=g1_email, email_verified=ev)):
                    r_ev = client.post("/api/v1/auth/google", json={"credential": mock_cred("unverified"), "state": ch_ev["state"], "challenge_token": ch_ev["challenge_token"]}, headers=CSRF_HEADERS)
                assert_true(r_ev.status_code == 401, f"[6] Expected 401 for email_verified={ev!r}, got {r_ev.status_code}")

            # 7. Missing Google subject (sub)
            ch_sub = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_sub, sub="", email=g1_email)):
                r_sub = client.post("/api/v1/auth/google", json={"credential": mock_cred("missing.sub"), "state": ch_sub["state"], "challenge_token": ch_sub["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_sub.status_code == 401, f"[7] Expected 401 for missing sub, got {r_sub.status_code}")

            # 17. Nonce mismatch + single-use challenge replay + state mismatch
            ch_nonce = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_nonce, sub=g1_sub, email=g1_email, nonce="tampered_nonce")):
                r_nonce = client.post("/api/v1/auth/google", json={"credential": mock_cred("bad.nonce"), "state": ch_nonce["state"], "challenge_token": ch_nonce["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_nonce.status_code == 401, f"[17] Expected 401 for nonce mismatch, got {r_nonce.status_code}")

            # Replay same consumed challenge even with right nonce
            with patch(PATCH_VERIFY, return_value=make_claims(ch_nonce, sub=g1_sub, email=g1_email)):
                r_replay = client.post("/api/v1/auth/google", json={"credential": mock_cred("replayed"), "state": ch_nonce["state"], "challenge_token": ch_nonce["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_replay.status_code == 401, f"[17] Expected 401 on challenge replay, got {r_replay.status_code}")

            # State mismatch
            ch_state = issue_challenge(client, tracked_revoked_jtis)
            r_state = client.post("/api/v1/auth/google", json={"credential": mock_cred("bad.state"), "state": "wrong-state", "challenge_token": ch_state["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_state.status_code == 401, f"[17] Expected 401 on state mismatch, got {r_state.status_code}")

            # ------------------------------------------------------------------
            # 10. Account Takeover Prevention via Email Matching
            # ------------------------------------------------------------------
            local_pw = "Stage3LocalUserPass!2026"
            local_email = f"s3_local_{uid}@trustshare.io"
            tracked_emails.append(local_email)
            r_reg_local = client.post("/api/v1/auth/register", json={"full_name": "Stage3 Local", "email": local_email, "password": local_pw, "role": "User"})
            assert_true(r_reg_local.status_code == 201, f"Local user reg failed: {r_reg_local.text}")

            ch_tk = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_tk, sub=f"attacker_sub_{uid}", email=local_email)):
                r_tk = client.post("/api/v1/auth/google", json={"credential": mock_cred("takeover"), "state": ch_tk["state"], "challenge_token": ch_tk["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_tk.status_code == 409, f"[10] Expected 409 Conflict on unlinked email takeover attempt, got {r_tk.status_code}")
            with SessionLocal() as db:
                u_loc = db.query(User).filter(User.email == local_email).first()
                assert_true(u_loc.google_sub is None and u_loc.auth_provider == "local", "[10] Account takeover modified local user!")
                takeover_audit = db.query(AuditLog).filter(AuditLog.user_id == u_loc.id, AuditLog.action == "UNAUTHORIZED_ACCESS").first()
                assert_true(takeover_audit is not None, "[10] Expected UNAUTHORIZED_ACCESS audit record on blocked link")

            # ------------------------------------------------------------------
            # 9 & 8. Safe Explicit Account Linking, Duplicate Identity (409), & Unlink
            # ------------------------------------------------------------------
            r_loc_login = client.post("/api/v1/auth/login", json={"email": local_email, "password": local_pw})
            assert_true(r_loc_login.status_code == 200, "Local login failed")
            loc_token = r_loc_login.json()["access_token"]
            loc_headers = {**CSRF_HEADERS, "Authorization": f"Bearer {loc_token}"}

            ch_mismatch = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_mismatch, sub=f"other_sub_{uid}", email="different@gmail.com")):
                r_mm = client.post("/api/v1/auth/google/link", json={"credential": mock_cred("mismatch"), "state": ch_mismatch["state"], "challenge_token": ch_mismatch["challenge_token"]}, headers=loc_headers)
            assert_true(r_mm.status_code == 400, f"[9] Expected 400 on link email mismatch, got {r_mm.status_code}")

            ch_dup = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_dup, sub=g1_sub, email=local_email)):
                r_dup = client.post("/api/v1/auth/google/link", json={"credential": mock_cred("dup"), "state": ch_dup["state"], "challenge_token": ch_dup["challenge_token"]}, headers=loc_headers)
            assert_true(r_dup.status_code == 409, f"[8] Expected 409 on duplicate google_sub across accounts, got {r_dup.status_code}")

            loc_sub = f"sub_local_linked_{uid}"
            ch_lnk = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_lnk, sub=loc_sub, email=local_email)):
                r_lnk = client.post("/api/v1/auth/google/link", json={"credential": mock_cred("link"), "state": ch_lnk["state"], "challenge_token": ch_lnk["challenge_token"]}, headers=loc_headers)
            assert_true(r_lnk.status_code == 200, f"[9] Explicit link failed: {r_lnk.status_code} {r_lnk.text}")
            assert_true(r_lnk.json()["auth_provider"] == "both" and r_lnk.json()["google_linked"] is True, "[9] Expected auth_provider=both")

            ch_both = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_both, sub=loc_sub, email=local_email)):
                r_both = client.post("/api/v1/auth/google", json={"credential": mock_cred("both"), "state": ch_both["state"], "challenge_token": ch_both["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_both.status_code == 200 and r_both.json()["user"]["auth_provider"] == "both", "[9] Google login failed after explicit link")

            r_unlnk = client.post("/api/v1/auth/google/unlink", headers=loc_headers)
            assert_true(r_unlnk.status_code == 200 and r_unlnk.json()["auth_provider"] == "local" and r_unlnk.json()["google_linked"] is False, f"[9] Safe unlink failed: {r_unlnk.text}")

            ch_g1_only = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_g1_only, sub=g1_sub, email=g1_email)):
                r_g1_tok = client.post("/api/v1/auth/google", json={"credential": mock_cred("g1.only"), "state": ch_g1_only["state"], "challenge_token": ch_g1_only["challenge_token"]}, headers=CSRF_HEADERS).json()["access_token"]
            r_g1_unlnk = client.post("/api/v1/auth/google/unlink", headers={**CSRF_HEADERS, "Authorization": f"Bearer {r_g1_tok}"})
            assert_true(r_g1_unlnk.status_code == 400, f"[9] Google-only unlink should fail with 400, got {r_g1_unlnk.status_code}")

            # ------------------------------------------------------------------
            # 11. Deactivated Account Login Rejection (403)
            # ------------------------------------------------------------------
            with SessionLocal() as db:
                db.query(User).filter(User.email == g1_email).update({"is_active": False})
                db.commit()
            ch_deact = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_deact, sub=g1_sub, email=g1_email)):
                r_deact = client.post("/api/v1/auth/google", json={"credential": mock_cred("deact"), "state": ch_deact["state"], "challenge_token": ch_deact["challenge_token"]}, headers=CSRF_HEADERS)
            assert_true(r_deact.status_code == 403, f"[11] Expected 403 for deactivated Google account, got {r_deact.status_code}")

            # ------------------------------------------------------------------
            # 12. Pre-Linked Admin, User, and Guest Roles Preserved
            # ------------------------------------------------------------------
            with SessionLocal() as db:
                for role_name in ("Admin", "User", "Guest"):
                    r_email = f"s3_role_{role_name.lower()}_{uid}@trustshare.io"
                    r_sub = f"sub_{role_name.lower()}_{uid}"
                    tracked_emails.append(r_email)
                    db.add(User(
                        full_name=f"Stage3 {role_name}",
                        email=r_email,
                        hashed_password=get_password_hash(local_pw),
                        role=role_name,
                        google_sub=r_sub,
                        auth_provider="both",
                        is_active=True,
                    ))
                db.commit()

            for role_name in ("Admin", "User", "Guest"):
                r_email = f"s3_role_{role_name.lower()}_{uid}@trustshare.io"
                r_sub = f"sub_{role_name.lower()}_{uid}"
                ch_role = issue_challenge(client, tracked_revoked_jtis)
                with patch(PATCH_VERIFY, return_value=make_claims(ch_role, sub=r_sub, email=r_email)):
                    rr = client.post("/api/v1/auth/google", json={"credential": mock_cred(role_name), "state": ch_role["state"], "challenge_token": ch_role["challenge_token"]}, headers=CSRF_HEADERS)
                assert_true(rr.status_code == 200 and rr.json()["user"]["role"] == role_name, f"[12] Failed role preservation for {role_name}: {rr.text}")

            # ------------------------------------------------------------------
            # 16. CSRF Origin & Cross-Site Enforcement on Google Endpoints
            # ------------------------------------------------------------------
            r_csrf_g = client.post(
                "/api/v1/auth/google",
                json={"credential": mock_cred("csrf1"), "state": "x", "challenge_token": "x"},
                headers={"Origin": "https://evil.example.com"},
            )
            assert_true(r_csrf_g.status_code == 403, f"[16] Expected 403 on untrusted Origin for /google, got {r_csrf_g.status_code}")

            r_csrf_link = client.post(
                "/api/v1/auth/google/link",
                json={"credential": mock_cred("csrf2"), "state": "x", "challenge_token": "x"},
                headers={"Authorization": f"Bearer {loc_token}", "Sec-Fetch-Site": "cross-site", "Origin": "http://localhost:5173"},
            )
            assert_true(r_csrf_link.status_code == 403, f"[16] Expected 403 on cross-site /google/link, got {r_csrf_link.status_code}")

            r_csrf_unlink = client.post(
                "/api/v1/auth/google/unlink",
                headers={"Authorization": f"Bearer {loc_token}", "Origin": "https://evil.example.com"},
            )
            assert_true(r_csrf_unlink.status_code == 403, f"[16] Expected 403 on untrusted Origin for /google/unlink, got {r_csrf_unlink.status_code}")

            # ------------------------------------------------------------------
            # 18-21. First-Time Google Onboarding (Individual, Organization, Replay, Guards)
            # ------------------------------------------------------------------
            ob_ind_email = f"s3_ob_ind_{uid}@gmail.com"
            ob_ind_sub = f"sub_ob_ind_{uid}"
            tracked_emails.append(ob_ind_email)
            client.cookies.clear()

            ch_ob1 = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_ob1, sub=ob_ind_sub, email=ob_ind_email)):
                r_ob1 = client.post(
                    "/api/v1/auth/google",
                    json={
                        "credential": mock_cred("ob_ind"),
                        "state": ch_ob1["state"],
                        "challenge_token": ch_ob1["challenge_token"],
                        "require_onboarding": True,
                    },
                    headers=CSRF_HEADERS,
                )
            assert_true(r_ob1.status_code == 200 and r_ob1.json().get("onboarding_required") is True, f"[18] Expected onboarding_required for new user: {r_ob1.text}")
            assert_true(not r_ob1.cookies.get(settings.REFRESH_COOKIE_NAME), "[18] Must not issue session cookie before onboarding completes")
            ob1_token = r_ob1.json()["onboarding_token"]

            # Privilege escalation & external bypass during Google onboarding blocked
            r_ob_admin = client.post(
                "/api/v1/auth/google/complete-onboarding",
                json={"onboarding_token": ob1_token, "account_type": "admin"},
                headers=CSRF_HEADERS,
            )
            assert_true(r_ob_admin.status_code == 403, f"[19] Expected 403 on admin onboarding attempt, got {r_ob_admin.status_code}")
            r_ob_ext = client.post(
                "/api/v1/auth/google/complete-onboarding",
                json={"onboarding_token": ob1_token, "account_type": "external"},
                headers=CSRF_HEADERS,
            )
            assert_true(r_ob_ext.status_code == 400, f"[19] Expected 400 on external onboarding attempt, got {r_ob_ext.status_code}")

            # Complete as Individual
            r_ob1_done = client.post(
                "/api/v1/auth/google/complete-onboarding",
                json={"onboarding_token": ob1_token, "account_type": "individual", "full_name": "Ind Google User"},
                headers=CSRF_HEADERS,
            )
            assert_true(r_ob1_done.status_code == 201 and r_ob1_done.json()["user"]["role"] == "User", f"[18] Individual onboarding failed: {r_ob1_done.text}")
            assert_true(bool(r_ob1_done.cookies.get(settings.REFRESH_COOKIE_NAME)), "[18] Missing refresh cookie after individual onboarding")

            # Single-use replay on onboarding_token rejected
            r_ob_replay = client.post(
                "/api/v1/auth/google/complete-onboarding",
                json={"onboarding_token": ob1_token, "account_type": "individual"},
                headers=CSRF_HEADERS,
            )
            assert_true(r_ob_replay.status_code in (401, 409), f"[20] Expected replay rejection on onboarding_token, got {r_ob_replay.status_code}")

            # Existing Google-linked user bypasses onboarding even with require_onboarding=True
            ch_existing_ob = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_existing_ob, sub=ob_ind_sub, email=ob_ind_email)):
                r_existing_ob = client.post(
                    "/api/v1/auth/google",
                    json={
                        "credential": mock_cred("ob_ind_login"),
                        "state": ch_existing_ob["state"],
                        "challenge_token": ch_existing_ob["challenge_token"],
                        "require_onboarding": True,
                    },
                    headers=CSRF_HEADERS,
                )
            assert_true(r_existing_ob.status_code == 200 and r_existing_ob.json().get("access_token") and "onboarding_required" not in r_existing_ob.json(), f"[21] Existing Google user should bypass onboarding: {r_existing_ob.text}")

            # New Google Organization onboarding
            ob_org_email = f"s3_ob_org_{uid}@company.com"
            ob_org_sub = f"sub_ob_org_{uid}"
            tracked_emails.append(ob_org_email)
            client.cookies.clear()
            ch_ob2 = issue_challenge(client, tracked_revoked_jtis)
            with patch(PATCH_VERIFY, return_value=make_claims(ch_ob2, sub=ob_org_sub, email=ob_org_email)):
                r_ob2 = client.post(
                    "/api/v1/auth/google",
                    json={
                        "credential": mock_cred("ob_org"),
                        "state": ch_ob2["state"],
                        "challenge_token": ch_ob2["challenge_token"],
                        "require_onboarding": True,
                    },
                    headers=CSRF_HEADERS,
                )
            assert_true(r_ob2.status_code == 200 and r_ob2.json().get("onboarding_required") is True, f"[21] Expected org onboarding token: {r_ob2.text}")
            ob2_token = r_ob2.json()["onboarding_token"]

            r_ob2_done = client.post(
                "/api/v1/auth/google/complete-onboarding",
                json={
                    "onboarding_token": ob2_token,
                    "account_type": "organization",
                    "full_name": "Org Owner Google",
                    "organization_name": f"Google Org {uid}",
                    "business_email": ob_org_email,
                },
                headers=CSRF_HEADERS,
            )
            assert_true(r_ob2_done.status_code == 201 and r_ob2_done.json()["user"]["role"] == "Organization" and r_ob2_done.json()["user"]["organization"]["name"] == f"Google Org {uid}", f"[21] Org Google onboarding failed: {r_ob2_done.text}")

            client.cookies.clear()
        print("ALL 21 STAGE 3 GOOGLE OAUTH & ONBOARDING TESTS (MOCKED VERIFIER) PASSED!", flush=True)
    finally:
        with SessionLocal() as db:
            rows = db.query(User).filter(User.email.in_(tracked_emails)).all()
            ids = [u.id for u in rows]
            if ids:
                org_ids = [o.id for o in db.query(Organization).filter(Organization.owner_user_id.in_(ids)).all()]
                db.query(Notification).filter(Notification.recipient_user_id.in_(ids)).delete(synchronize_session=False)
                db.query(RefreshToken).filter(RefreshToken.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(AuditLog).filter(AuditLog.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(SecurityEvent).filter(SecurityEvent.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(RevokedToken).filter(RevokedToken.user_id.in_(ids)).delete(synchronize_session=False)
                if org_ids:
                    db.query(OrganizationMember).filter(OrganizationMember.organization_id.in_(org_ids)).delete(synchronize_session=False)
                db.query(OrganizationMember).filter(OrganizationMember.user_id.in_(ids)).delete(synchronize_session=False)
                if org_ids:
                    db.query(AuditLog).filter(AuditLog.organization_id.in_(org_ids)).delete(synchronize_session=False)
                    db.query(Organization).filter(Organization.id.in_(org_ids)).delete(synchronize_session=False)
            db.query(User).filter(User.email.in_(tracked_emails)).delete(synchronize_session=False)
            if tracked_revoked_jtis:
                db.query(RevokedToken).filter(RevokedToken.jti.in_(tracked_revoked_jtis)).delete(synchronize_session=False)
            db.commit()


if __name__ == "__main__":
    run_stage3_google_oauth_suite()
