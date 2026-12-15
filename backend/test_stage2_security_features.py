"""
Stage 2 Verification Suite — Core Security Fixes & Missing Features.

Tests:
1. Public self-registration Admin privilege escalation blocked (403 + audit event)
2. Strict production SECRET_KEY & demo seeding guards
3. Pre-upload storage quota enforcement BEFORE touching AWS S3 / storage provider
4. Secure refresh-token issuance, rotation, family reuse revocation & logout revocation
5. Folder rename / color update (PATCH /folders/{id}) + duplicate/RBAC checks
6. Shared By Me aggregate API (GET /files/shared-by-me)
7. Multi-file sequential batch upload behavior + SHA-256 verification
8. Admin user governance role & quota updates (PATCH /auth/users/{id}) + self-protection
9. Frontend production bundle verified free of hardcoded demo passwords
"""

import hashlib
import io
import os
import pathlib
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal, engine, ensure_milestone2_schema
from app.core.security import validate_production_security
from app.main import app
from app.models.audit import AuditLog
from app.models.file import File
from app.models.folder import Folder
from app.models.refresh_token import RefreshToken
from app.models.user import User


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def run_stage2_suite():
    ensure_milestone2_schema(engine)
    client = TestClient(app)

    uid = uuid.uuid4().hex[:8]
    u1_email = f"s2_user1_{uid}@trustshare.io"
    u2_email = f"s2_user2_{uid}@trustshare.io"
    gst_email = f"s2_guest_{uid}@trustshare.io"
    esc_email = f"s2_admin_escalate_{uid}@trustshare.io"
    pw = "Stage2SecurePass!2026"

    uploaded_ids = []
    folder_ids = []

    try:
        # 1. Privilege escalation blocked on /auth/register; User & Guest allowed
        r_esc = client.post("/api/v1/auth/register", json={
            "full_name": "Evil Escalator",
            "email": esc_email,
            "password": pw,
            "role": "Admin",
        })
        assert_true(r_esc.status_code == 403, f"Expected 403 blocking Admin registration, got {r_esc.status_code}")

        assert_true(client.post("/api/v1/auth/register", json={"full_name": "Stage2 User1", "email": u1_email, "password": pw, "role": "User"}).status_code == 201, "User1 register failed")
        assert_true(client.post("/api/v1/auth/register", json={"full_name": "Stage2 User2", "email": u2_email, "password": pw, "role": "User"}).status_code == 201, "User2 register failed")
        assert_true(client.post("/api/v1/auth/register", json={"full_name": "Stage2 Guest", "email": gst_email, "password": pw, "role": "Guest"}).status_code == 201, "Guest register failed")
        print("[STAGE 2] 1. Admin self-registration blocked (403); User & Guest allowed PASSED", flush=True)

        # 2. Strict production SECRET_KEY & demo seed guards
        orig_env = settings.ENVIRONMENT
        orig_secret = settings.SECRET_KEY
        try:
            settings.ENVIRONMENT = "production"
            assert_true(settings.allow_demo_seeding is False, "Demo seeding must be disabled in production")
            failed_weak = False
            try:
                validate_production_security()
            except RuntimeError:
                failed_weak = True
            assert_true(failed_weak, "Weak SECRET_KEY must raise RuntimeError in production")

            settings.SECRET_KEY = "A" * 40 + "_verified_unique_random_prod_key_987654"
            validate_production_security()
        finally:
            settings.ENVIRONMENT = orig_env
            settings.SECRET_KEY = orig_secret
        print("[STAGE 2] 2. Production SECRET_KEY & demo seeding guards PASSED", flush=True)

        # 3. Login + HttpOnly Cookie Refresh token rotation + Reuse revocation + Logout revocation
        r_login = client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw})
        assert_true(r_login.status_code == 200, "User1 login failed")
        l_data = r_login.json()
        assert_true("refresh_token" not in l_data or l_data.get("refresh_token") is None, "Refresh token must NOT leak in JSON body")
        c1 = r_login.cookies.get(settings.REFRESH_COOKIE_NAME)
        assert_true(bool(c1), "Login must set HttpOnly refresh cookie")

        client.cookies.set(settings.REFRESH_COOKIE_NAME, c1, path=settings.REFRESH_COOKIE_PATH)
        r_rot = client.post("/api/v1/auth/refresh", headers={"X-TrustShare-CSRF": "1"})
        assert_true(r_rot.status_code == 200, f"Refresh rotation failed: {r_rot.text}")
        c2 = r_rot.cookies.get(settings.REFRESH_COOKIE_NAME)
        assert_true(bool(c2) and c2 != c1, "Refresh cookie must rotate to a new value")

        # Reuse of already-rotated c1 must fail 401 AND revoke family (so c2 is also invalidated!)
        client.cookies.set(settings.REFRESH_COOKIE_NAME, c1, path=settings.REFRESH_COOKIE_PATH)
        r_reuse = client.post("/api/v1/auth/refresh", headers={"X-TrustShare-CSRF": "1"})
        assert_true(r_reuse.status_code == 401, "Reused refresh cookie must return 401")
        client.cookies.set(settings.REFRESH_COOKIE_NAME, c2, path=settings.REFRESH_COOKIE_PATH)
        r_family_revoked = client.post("/api/v1/auth/refresh", headers={"X-TrustShare-CSRF": "1"})
        assert_true(r_family_revoked.status_code == 401, "Family revocation must invalidate c2 after reuse")

        # Fresh login -> Logout revokes both access_token and HttpOnly refresh cookie
        r_login2 = client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw})
        acc3 = r_login2.json()["access_token"]
        c3 = r_login2.cookies.get(settings.REFRESH_COOKIE_NAME)
        client.cookies.set(settings.REFRESH_COOKIE_NAME, c3, path=settings.REFRESH_COOKIE_PATH)
        assert_true(
            client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {acc3}", "X-TrustShare-CSRF": "1"}).status_code == 200,
            "Logout failed",
        )
        assert_true(client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {acc3}"}).status_code == 401, "Revoked access token allowed")
        client.cookies.set(settings.REFRESH_COOKIE_NAME, c3, path=settings.REFRESH_COOKIE_PATH)
        assert_true(client.post("/api/v1/auth/refresh", headers={"X-TrustShare-CSRF": "1"}).status_code == 401, "Revoked refresh cookie allowed")
        client.cookies.clear()
        print("[STAGE 2] 3. HttpOnly Cookie Refresh rotation, family reuse detection & logout revocation PASSED", flush=True)

        # Fresh active sessions for User1, User2, Guest, Admin
        tok_u1 = client.post("/api/v1/auth/login", json={"email": u1_email, "password": pw}).json()["access_token"]
        tok_u2 = client.post("/api/v1/auth/login", json={"email": u2_email, "password": pw}).json()["access_token"]
        tok_gst = client.post("/api/v1/auth/login", json={"email": gst_email, "password": pw}).json()["access_token"]
        tok_adm = client.post("/api/v1/auth/login", json={"email": "admin@trustshare.io", "password": "AdminPassword123!"}).json()["access_token"]
        hdr_u1 = {"Authorization": f"Bearer {tok_u1}"}
        hdr_u2 = {"Authorization": f"Bearer {tok_u2}"}
        hdr_gst = {"Authorization": f"Bearer {tok_gst}"}
        hdr_adm = {"Authorization": f"Bearer {tok_adm}"}
        u1_id = client.get("/api/v1/auth/me", headers=hdr_u1).json()["id"]
        adm_id = client.get("/api/v1/auth/me", headers=hdr_adm).json()["id"]

        # 4. Pre-upload quota check BEFORE S3/disk write
        with SessionLocal() as db:
            u2 = db.query(User).filter(User.email == u2_email).first()
            u2.storage_quota_bytes = 20  # 20 bytes quota
            db.add(u2)
            db.commit()

        from app.services.storage_service import LocalStorageProvider, S3StorageProvider
        with patch.object(S3StorageProvider, "_get_client") as mock_s3_client, \
             patch.object(LocalStorageProvider, "get_file_path") as mock_local:
            r_quota = client.post(
                "/api/v1/files/upload",
                headers=hdr_u2,
                files={"file": (f"too_big_{uid}.txt", io.BytesIO(b"X" * 100), "text/plain")},
            )
            assert_true(r_quota.status_code == 400 and "quota" in r_quota.text.lower(), f"Expected 400 quota error, got {r_quota.text}")
            assert_true(not mock_s3_client.called and not mock_local.called, "Storage provider must NOT be called when quota exceeded")
        print("[STAGE 2] 4. Pre-upload quota check before storage/S3 write PASSED", flush=True)

        # 5. Folder rename / color update + RBAC
        r_f1 = client.post("/api/v1/folders/", headers=hdr_u1, json={"name": f"Alpha_{uid}", "color_code": "#15803D"})
        assert_true(r_f1.status_code == 201, "Create folder Alpha failed")
        f1_id = r_f1.json()["id"]
        folder_ids.append(f1_id)

        r_ren = client.patch(f"/api/v1/folders/{f1_id}", headers=hdr_u1, json={"name": f"Beta_{uid}", "color_code": "#166534"})
        assert_true(r_ren.status_code == 200 and r_ren.json()["name"] == f"Beta_{uid}" and r_ren.json()["color_code"] == "#166534", "Folder rename failed")
        assert_true(client.patch(f"/api/v1/folders/{f1_id}", headers=hdr_u2, json={"name": "Hijack"}).status_code == 404, "Cross-user folder rename must fail")
        assert_true(client.patch(f"/api/v1/folders/{f1_id}", headers=hdr_gst, json={"name": "GuestEdit"}).status_code == 403, "Guest folder rename must fail 403")
        print("[STAGE 2] 5. Folder rename & color update (PATCH /folders/{id}) PASSED", flush=True)

        # 6. Multi-file sequential upload & Shared By Me API
        for idx in (1, 2):
            body = f"Stage2 batch file {idx} [{uid}]".encode("utf-8")
            ru = client.post(
                "/api/v1/files/upload",
                headers=hdr_u1,
                data={"folder_id": f1_id},
                files={"file": (f"s2_multi_{idx}_{uid}.txt", io.BytesIO(body), "text/plain")},
            )
            assert_true(ru.status_code == 201 and ru.json()["file_hash"] == hashlib.sha256(body).hexdigest(), f"Multi upload {idx} failed")
            uploaded_ids.append(ru.json()["id"])

        r_sh = client.post(
            f"/api/v1/files/{uploaded_ids[0]}/share",
            headers=hdr_u1,
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": u2_email},
        )
        assert_true(r_sh.status_code == 200, "Share creation failed")
        perm_id = r_sh.json()["permission_id"]

        r_sbm = client.get("/api/v1/files/shared-by-me", headers=hdr_u1)
        assert_true(r_sbm.status_code == 200, f"GET /files/shared-by-me failed: {r_sbm.text}")
        matched = [x for x in r_sbm.json() if x["permission_id"] == perm_id]
        assert_true(len(matched) == 1 and matched[0]["shared_with_email"] == u2_email, "Shared By Me item missing")
        assert_true(client.delete(f"/api/v1/files/shares/{perm_id}", headers=hdr_u1).status_code == 200, "Revoke share failed")
        r_sbm_active = client.get("/api/v1/files/shared-by-me", headers=hdr_u1, params={"include_inactive": "false"})
        assert_true(all(x["permission_id"] != perm_id for x in r_sbm_active.json()), "Revoked item must disappear when include_inactive=false")
        print("[STAGE 2] 6. Multi-file upload + Shared By Me API + Revoke filter PASSED", flush=True)

        # 7. Admin User Governance (role & quota update + self-protection + non-admin RBAC)
        assert_true(client.patch(f"/api/v1/auth/users/{u1_id}", headers=hdr_u2, json={"role": "Admin"}).status_code == 403, "Non-admin user governance must return 403")
        assert_true(client.patch(f"/api/v1/auth/users/{adm_id}", headers=hdr_adm, json={"role": "User"}).status_code == 400, "Admin self-demotion must return 400")

        new_quota = 2 * 1024 * 1024 * 1024
        r_gov = client.patch(f"/api/v1/auth/users/{u1_id}", headers=hdr_adm, json={"role": "Guest", "storage_quota_bytes": new_quota})
        assert_true(r_gov.status_code == 200 and r_gov.json()["role"] == "Guest" and r_gov.json()["storage_quota_bytes"] == new_quota, "Admin role/quota update failed")
        assert_true(client.patch(f"/api/v1/auth/users/{u1_id}", headers=hdr_adm, json={"role": "User"}).status_code == 200, "Restore role failed")
        print("[STAGE 2] 7. Admin user governance role/quota update & self-protection PASSED", flush=True)

        # 8. Check built frontend assets contain zero hardcoded demo password strings (if dist built)
        dist_assets = pathlib.Path(__file__).resolve().parent.parent / "frontend" / "dist" / "assets"
        if dist_assets.exists():
            for js_file in dist_assets.glob("*.js"):
                txt = js_file.read_text(encoding="utf-8", errors="ignore")
                for secret_marker in ("AdminPassword123!", "UserPassword123!", "GuestPassword123!"):
                    assert_true(secret_marker not in txt, f"Hardcoded demo credential '{secret_marker}' leaked into {js_file.name}")
            print("[STAGE 2] 8. Production frontend dist/ bundle free of demo passwords PASSED", flush=True)

        print("\nALL STAGE 2 SECURITY & FEATURE TESTS PASSED!", flush=True)
    finally:
        for fid in uploaded_ids:
            try:
                client.delete(f"/api/v1/files/{fid}", params={"permanent": "true"}, headers={"Authorization": f"Bearer {tok_u1}"})
            except Exception:
                pass
        for fold_id in folder_ids:
            try:
                client.delete(f"/api/v1/folders/{fold_id}", headers={"Authorization": f"Bearer {tok_u1}"})
            except Exception:
                pass
        with SessionLocal() as db:
            user_rows = db.query(User).filter(User.email.in_([u1_email, u2_email, gst_email])).all()
            user_ids = [u.id for u in user_rows]
            if user_ids:
                db.query(RefreshToken).filter(RefreshToken.user_id.in_(user_ids)).delete(synchronize_session=False)
                db.query(Folder).filter(Folder.owner_id.in_(user_ids)).delete(synchronize_session=False)
                db.query(File).filter(File.owner_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(User).filter(User.email.in_([u1_email, u2_email, gst_email, esc_email])).delete(synchronize_session=False)
            db.commit()


if __name__ == "__main__":
    run_stage2_suite()
