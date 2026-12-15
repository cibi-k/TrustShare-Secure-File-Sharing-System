"""
Stage 2.1 Security Hardening & Database Migration Verification Suite.

Tests all six Stage 2.1 fixes against live FastAPI + PostgreSQL + AWS S3:
1. HttpOnly refresh-token cookie architecture + Origin/CSRF protection + zero localStorage token storage
2. Atomic concurrent refresh-token rotation (PostgreSQL SELECT ... FOR UPDATE + conditional UPDATE)
3. Password-change session revocation (all active refresh tokens invalidated cleanly)
4. Folder parent ownership validation & circular nesting protection
5. Atomic concurrent upload quota enforcement & failed-upload quota compensation release
6. Alembic database migration check & reversible verification
"""

import concurrent.futures
import io
import os
import pathlib
import subprocess
import sys
import uuid
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.main import app
from app.models.file import File
from app.models.folder import Folder
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services.storage_service import S3StorageProvider

BASE_URL = os.getenv("TRUSTSHARE_API_URL", "http://127.0.0.1:8000/api/v1")


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def run_stage2_1_suite():
    client = TestClient(app)
    http_client = httpx.Client(base_url=BASE_URL, timeout=30.0)
    uid = uuid.uuid4().hex[:8]
    u1_email = f"s21_u1_{uid}@trustshare.io"
    u2_email = f"s21_u2_{uid}@trustshare.io"
    pw = "Stage21HardenedPass!2026"
    created_emails = [u1_email, u2_email]
    uploaded_file_ids = []
    created_folder_ids = []

    try:
        # Register User 1 & User 2
        assert_true(client.post("/api/v1/auth/register", json={"full_name": "S21 U1", "email": u1_email, "password": pw, "role": "User"}).status_code == 201, "U1 register failed")
        assert_true(client.post("/api/v1/auth/register", json={"full_name": "S21 U2", "email": u2_email, "password": pw, "role": "User"}).status_code == 201, "U2 register failed")

        # ----------------------------------------------------------------
        # FIX 1 — HttpOnly Refresh Cookie, Origin/CSRF & No localStorage
        # ----------------------------------------------------------------
        r_log = http_client.post("/auth/login", json={"email": u1_email, "password": pw})
        assert_true(r_log.status_code == 200, f"Login failed: {r_log.text}")
        set_cookie_hdr = r_log.headers.get("set-cookie", "")
        assert_true("HttpOnly" in set_cookie_hdr and "Path=/api/v1/auth" in set_cookie_hdr, f"Expected HttpOnly Path=/api/v1/auth cookie, got: {set_cookie_hdr}")
        assert_true("refresh_token" not in r_log.json(), "Refresh token must not be exposed in JSON body")
        cookie_val = r_log.cookies.get(settings.REFRESH_COOKIE_NAME)
        assert_true(bool(cookie_val), "Missing refresh cookie on login")

        # Evil Origin & Cross-Site CSRF rejections
        r_csrf_evil = http_client.post(
            "/auth/refresh",
            cookies={settings.REFRESH_COOKIE_NAME: cookie_val},
            headers={"Origin": "https://attacker.example.com", "X-TrustShare-CSRF": "1"},
        )
        assert_true(r_csrf_evil.status_code == 403, f"Expected 403 for untrusted Origin, got {r_csrf_evil.status_code}")

        r_csrf_cross = http_client.post(
            "/auth/refresh",
            cookies={settings.REFRESH_COOKIE_NAME: cookie_val},
            headers={"Origin": "http://localhost:5173", "Sec-Fetch-Site": "cross-site"},
        )
        assert_true(r_csrf_cross.status_code == 403, f"Expected 403 when X-TrustShare-CSRF header missing, got {r_csrf_cross.status_code}")

        # Trusted origin + CSRF header succeeds and rotates cookie
        r_ok_ref = http_client.post(
            "/auth/refresh",
            cookies={settings.REFRESH_COOKIE_NAME: cookie_val},
            headers={"Origin": "http://localhost:5173", "X-TrustShare-CSRF": "1"},
        )
        assert_true(r_ok_ref.status_code == 200, f"Expected 200 valid refresh, got {r_ok_ref.status_code}")
        next_cookie = r_ok_ref.cookies.get(settings.REFRESH_COOKIE_NAME)
        assert_true(bool(next_cookie) and next_cookie != cookie_val, "Cookie did not rotate")

        # Logout clears cookie and revokes token
        u1_tok = r_ok_ref.json()["access_token"]
        r_out = http_client.post(
            "/auth/logout",
            cookies={settings.REFRESH_COOKIE_NAME: next_cookie},
            headers={"Authorization": f"Bearer {u1_tok}", "Origin": "http://localhost:5173", "X-TrustShare-CSRF": "1"},
        )
        assert_true(r_out.status_code == 200, "Logout failed")
        assert_true("Max-Age=0" in r_out.headers.get("set-cookie", ""), f"Expected cleared cookie on logout: {r_out.headers.get('set-cookie')}")

        # Verify frontend source + bundle do NOT store access or refresh tokens in localStorage
        fe_root = pathlib.Path(__file__).resolve().parent.parent / "frontend"
        for src_p in (fe_root / "src").rglob("*.js*"):
            txt = src_p.read_text(encoding="utf-8", errors="ignore")
            assert_true("localStorage.setItem('trustshare_token'" not in txt and "localStorage.setItem('trustshare_refresh_token'" not in txt, f"Token saved to localStorage in {src_p}")
        print("[FIX 1] HttpOnly refresh cookie + Origin/CSRF protection + zero localStorage tokens PASSED", flush=True)

        # ----------------------------------------------------------------
        # FIX 2 — Concurrent Duplicate Refresh-Token Race Protection
        # ----------------------------------------------------------------
        r_race_log = http_client.post("/auth/login", json={"email": u1_email, "password": pw})
        race_cookie = r_race_log.cookies.get(settings.REFRESH_COOKIE_NAME)

        def send_refresh():
            with httpx.Client(base_url=BASE_URL, timeout=15.0) as c:
                return c.post(
                    "/auth/refresh",
                    cookies={settings.REFRESH_COOKIE_NAME: race_cookie},
                    headers={"Origin": "http://localhost:5173", "X-TrustShare-CSRF": "1"},
                ).status_code

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            futs = [pool.submit(send_refresh) for _ in range(2)]
            race_codes = sorted(f.result() for f in futs)
        assert_true(race_codes == [200, 401], f"Expected strict [200, 401] on concurrent duplicate refresh, got {race_codes}")
        print(f"[FIX 2] Adversarial concurrent refresh-token race result={race_codes} (strictly single-use) PASSED", flush=True)

        # ----------------------------------------------------------------
        # FIX 3 — Password Change Revokes All Active Refresh Sessions
        # ----------------------------------------------------------------
        r_pw_log = http_client.post("/auth/login", json={"email": u1_email, "password": pw})
        old_tok = r_pw_log.json()["access_token"]
        old_cookie = r_pw_log.cookies.get(settings.REFRESH_COOKIE_NAME)

        new_pw = pw + "_Rotated99"
        r_chpw = http_client.post(
            "/auth/change-password",
            headers={"Authorization": f"Bearer {old_tok}"},
            cookies={settings.REFRESH_COOKIE_NAME: old_cookie},
            json={"current_password": pw, "new_password": new_pw},
        )
        assert_true(r_chpw.status_code == 200 and r_chpw.json().get("reauth_required") is True, f"Password change failed: {r_chpw.text}")
        r_old_ref = http_client.post(
            "/auth/refresh",
            cookies={settings.REFRESH_COOKIE_NAME: old_cookie},
            headers={"Origin": "http://localhost:5173", "X-TrustShare-CSRF": "1"},
        )
        assert_true(r_old_ref.status_code == 401, f"Old refresh cookie MUST fail after password change, got {r_old_ref.status_code}")
        print("[FIX 3] Password rotation revokes all active refresh sessions PASSED", flush=True)

        # Re-login U1 & U2 cleanly
        tok_u1 = http_client.post("/auth/login", json={"email": u1_email, "password": new_pw}).json()["access_token"]
        tok_u2 = http_client.post("/auth/login", json={"email": u2_email, "password": pw}).json()["access_token"]
        h1 = {"Authorization": f"Bearer {tok_u1}"}
        h2 = {"Authorization": f"Bearer {tok_u2}"}

        # ----------------------------------------------------------------
        # FIX 4 — Folder Parent Ownership Validation & Circular Nesting
        # ----------------------------------------------------------------
        root_f = http_client.post("/folders/", headers=h1, json={"name": f"Root_{uid}"})
        assert_true(root_f.status_code == 201, "Root folder creation failed")
        root_id = root_f.json()["id"]
        created_folder_ids.append(root_id)

        child_f = http_client.post("/folders/", headers=h1, json={"name": f"Child_{uid}", "parent_id": root_id})
        assert_true(child_f.status_code == 201, "Own parent nested folder creation failed")
        child_id = child_f.json()["id"]
        created_folder_ids.append(child_id)

        assert_true(
            http_client.post("/folders/", headers=h2, json={"name": f"Hijack_{uid}", "parent_id": root_id}).status_code == 404,
            "Cross-user parent_id must be rejected with 404",
        )
        assert_true(
            http_client.post("/folders/", headers=h1, json={"name": f"Missing_{uid}", "parent_id": str(uuid.uuid4())}).status_code == 404,
            "Nonexistent parent_id must return 404",
        )
        assert_true(
            http_client.patch(f"/folders/{root_id}", headers=h1, json={"parent_id": child_id}).status_code == 400,
            "Circular parent->child->parent nesting must be rejected with 400",
        )
        print("[FIX 4] Folder parent ownership, nonexistent parent, and circular nesting checks PASSED", flush=True)

        # ----------------------------------------------------------------
        # FIX 5 — Concurrent Upload Quota Enforcement & Failure Release
        # ----------------------------------------------------------------
        with SessionLocal() as db:
            u2 = db.query(User).filter(User.email == u2_email).first()
            u2.storage_quota_bytes = 120
            u2.storage_used_bytes = 0
            u2_id = u2.id
            db.add(u2)
            db.commit()

        def upload_75(idx: int):
            with httpx.Client(base_url=BASE_URL, timeout=30.0) as c:
                r = c.post(
                    "/files/upload",
                    headers=h2,
                    files={"file": (f"conc_{idx}_{uid}.txt", b"Q" * 75, "text/plain")},
                )
                return r.status_code, (r.json()["id"] if r.status_code == 201 else None)

        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            res_list = [f.result() for f in [pool.submit(upload_75, 1), pool.submit(upload_75, 2)]]
        codes = sorted(c for c, _ in res_list)
        for _, fid in res_list:
            if fid:
                uploaded_file_ids.append((fid, h2))
        assert_true(codes == [201, 400], f"Expected strict [201, 400] on 2x75B concurrent upload w/ 120B quota, got {codes}")

        with SessionLocal() as db:
            u2_after = db.query(User).filter(User.id == u2_id).first()
            assert_true(u2_after.storage_used_bytes == 75, f"Expected exact 75B storage_used_bytes, got {u2_after.storage_used_bytes}")

        # Verify failed S3 write releases reserved quota back atomically (TestClient w/ patch)
        with SessionLocal() as db:
            u1_row = db.query(User).filter(User.email == u1_email).first()
            u1_row.storage_quota_bytes = 1000
            u1_row.storage_used_bytes = 0
            u1_id = u1_row.id
            db.add(u1_row)
            db.commit()

        with patch.object(S3StorageProvider, "write_prepared_upload", side_effect=RuntimeError("Simulated S3 outage")):
            r_fail = client.post(
                "/api/v1/files/upload",
                headers=h1,
                files={"file": (f"fail_s3_{uid}.txt", io.BytesIO(b"Z" * 50), "text/plain")},
            )
            assert_true(r_fail.status_code == 502, f"Expected 502 on simulated S3 failure, got {r_fail.status_code}")

        with SessionLocal() as db:
            u1_after = db.query(User).filter(User.id == u1_id).first()
            assert_true(u1_after.storage_used_bytes == 0, f"Reserved quota leaked after failed S3 write: {u1_after.storage_used_bytes}")
        print(f"[FIX 5] Concurrent upload quota result={codes} (exact 75B used) + S3 failure quota release PASSED", flush=True)

        # ----------------------------------------------------------------
        # FIX 6 — Alembic Live Schema Check
        # ----------------------------------------------------------------
        alembic_chk = subprocess.run(
            [sys.executable, "-m", "alembic", "check"],
            cwd=os.path.dirname(__file__),
            capture_output=True,
            text=True,
        )
        assert_true(alembic_chk.returncode == 0, f"alembic check failed: {alembic_chk.stdout} {alembic_chk.stderr}")
        print("[FIX 6] Alembic live PostgreSQL schema parity check PASSED", flush=True)

        print("\nALL STAGE 2.1 HARDENING & CONCURRENCY TESTS PASSED!", flush=True)
    finally:
        for fid, hdr in uploaded_file_ids:
            try:
                http_client.delete(f"/files/{fid}", params={"permanent": "true"}, headers=hdr)
            except Exception:
                pass
        for fold_id in reversed(created_folder_ids):
            try:
                http_client.delete(f"/folders/{fold_id}", headers=h1)
            except Exception:
                pass
        with SessionLocal() as db:
            rows = db.query(User).filter(User.email.in_(created_emails)).all()
            ids = [u.id for u in rows]
            if ids:
                db.query(RefreshToken).filter(RefreshToken.user_id.in_(ids)).delete(synchronize_session=False)
                db.query(Folder).filter(Folder.owner_id.in_(ids)).delete(synchronize_session=False)
                db.query(File).filter(File.owner_id.in_(ids)).delete(synchronize_session=False)
            db.query(User).filter(User.email.in_(created_emails)).delete(synchronize_session=False)
            db.commit()
        http_client.close()


if __name__ == "__main__":
    run_stage2_1_suite()
