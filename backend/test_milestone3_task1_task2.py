"""
Milestone 3 — Task 1 (Activity Monitoring) & Task 2 (Audit Logging Workflows) Verification Suite.

Runs 100% live tests against PostgreSQL 17 (`trustshare_db`) and the FastAPI application
(with real AWS S3 file upload/cleanup), verifying:
- All required canonical audit/activity event types
- Activity filtering, date range, search, pagination, summary counts
- Strict RBAC & IDOR isolation (Users see only own activity; Admin-only Audit Logs)
- Immutability of audit_logs (DELETE/PATCH blocked cleanly)
- Strict redaction/exclusion of passwords, JWT tokens, AWS credentials, and plaintext file contents
"""

import io
import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.database import SessionLocal, engine, ensure_milestone2_schema
from app.main import app
from app.models.audit import AuditLog
from app.models.file import File
from app.models.folder import Folder
from app.models.permission import FilePermission
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.services.audit_service import record_event
from app.services.storage_service import get_s3_storage_provider


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def run_milestone3_tests():
    ensure_milestone2_schema(engine)
    client = TestClient(app)

    uid = uuid.uuid4().hex[:8]
    user_a_email = f"m3_user_a_{uid}@trustshare.io"
    user_b_email = f"m3_user_b_{uid}@trustshare.io"
    secret_pw = "M3SecretPassword!987"
    secret_file_body = b"TOP_SECRET_FILE_BODY_MUST_NEVER_BE_IN_AUDIT_LOGS_" + uid.encode("utf-8")

    # 1. Register User A & User B cleanly
    r_reg_a = client.post("/api/v1/auth/register", json={
        "full_name": "M3 Alice",
        "email": user_a_email,
        "password": secret_pw,
        "role": "User",
    })
    r_reg_b = client.post("/api/v1/auth/register", json={
        "full_name": "M3 Bob",
        "email": user_b_email,
        "password": secret_pw,
        "role": "User",
    })
    assert_true(r_reg_a.status_code == 201 and r_reg_b.status_code == 201, "Registration failed")

    # 2. Failed login attempt -> recorded as LOGIN_FAILED (FAILURE) without password
    r_fail = client.post("/api/v1/auth/login", json={
        "email": user_a_email,
        "password": "WrongPassword999!",
    })
    assert_true(r_fail.status_code == 401, "Expected 401 on wrong password")

    # 3. Successful logins for User A, User B, Admin & Guest
    tok_a = client.post("/api/v1/auth/login", json={"email": user_a_email, "password": secret_pw}).json()["access_token"]
    tok_b = client.post("/api/v1/auth/login", json={"email": user_b_email, "password": secret_pw}).json()["access_token"]
    tok_adm = client.post("/api/v1/auth/login", json={"email": "admin@trustshare.io", "password": "AdminPassword123!"}).json()["access_token"]
    tok_gst = client.post("/api/v1/auth/login", json={"email": "guest@trustshare.io", "password": "GuestPassword123!"}).json()["access_token"]

    hdr_a = {"Authorization": f"Bearer {tok_a}"}
    hdr_b = {"Authorization": f"Bearer {tok_b}"}
    hdr_adm = {"Authorization": f"Bearer {tok_adm}"}
    hdr_gst = {"Authorization": f"Bearer {tok_gst}"}

    user_a_id = client.get("/api/v1/auth/me", headers=hdr_a).json()["id"]
    user_b_id = client.get("/api/v1/auth/me", headers=hdr_b).json()["id"]

    uploaded_file_id = None
    uploaded_stored_name = None

    try:
        # 4. File upload, metadata access, download, share, permission update, revoke, unauthorized access, delete
        r_up = client.post(
            "/api/v1/files/upload",
            headers=hdr_a,
            files={"file": (f"m3_audit_{uid}.txt", io.BytesIO(secret_file_body), "text/plain")},
        )
        assert_true(r_up.status_code == 201, f"Upload failed: {r_up.text}")
        uploaded_file_id = r_up.json()["id"]
        uploaded_stored_name = r_up.json()["filename"]

        assert_true(client.get(f"/api/v1/files/{uploaded_file_id}", headers=hdr_a).status_code == 200, "File access failed")
        assert_true(client.get(f"/api/v1/files/{uploaded_file_id}/download", headers=hdr_a).status_code == 200, "Download failed")

        # User B unauthorized access -> 404 + UNAUTHORIZED_ACCESS recorded for User B
        assert_true(client.get(f"/api/v1/files/{uploaded_file_id}/download", headers=hdr_b).status_code == 404, "IDOR download must fail")

        # Guest write attempt -> 403 + UNAUTHORIZED_ACCESS recorded
        assert_true(
            client.post(
                "/api/v1/files/upload",
                headers=hdr_gst,
                files={"file": ("guest_blocked.txt", io.BytesIO(b"nope"), "text/plain")},
            ).status_code == 403,
            "Guest upload should be 403",
        )

        # Share + permission update + revoke
        r_sh = client.post(
            f"/api/v1/files/{uploaded_file_id}/share",
            headers=hdr_a,
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": user_b_email},
        )
        assert_true(r_sh.status_code == 200, f"Share failed: {r_sh.text}")
        perm_id = r_sh.json()["permission_id"]

        r_pu = client.patch(
            f"/api/v1/files/{uploaded_file_id}/shares/{perm_id}",
            headers=hdr_a,
            json={"access_level": "editor", "expires_in_hours": 48},
        )
        assert_true(r_pu.status_code == 200 and r_pu.json()["access_level"] == "editor", f"Permission update failed: {r_pu.text}")

        r_rev = client.delete(f"/api/v1/files/shares/{perm_id}", headers=hdr_a)
        assert_true(r_rev.status_code == 200, "Share revoke failed")

        # Permanent delete (records FILE_DELETED and frees S3/disk)
        assert_true(client.delete(f"/api/v1/files/{uploaded_file_id}?permanent=true", headers=hdr_a).status_code == 200, "Delete failed")
        uploaded_file_id = None

        # Logout User A (records LOGOUT)
        assert_true(client.post("/api/v1/auth/logout", headers=hdr_a).status_code == 200, "Logout failed")

        # 5. Re-login User A & test Activity Monitoring API + strict IDOR isolation
        tok_a2 = client.post("/api/v1/auth/login", json={"email": user_a_email, "password": secret_pw}).json()["access_token"]
        hdr_a2 = {"Authorization": f"Bearer {tok_a2}"}

        r_act_a = client.get("/api/v1/activities/", headers=hdr_a2, params={"page": 1, "page_size": 50})
        assert_true(r_act_a.status_code == 200, f"User A activities failed: {r_act_a.text}")
        act_data_a = r_act_a.json()
        assert_true(act_data_a["scope"] == "mine", "Expected mine scope")
        assert_true(all(item["user_id"] == user_a_id for item in act_data_a["items"]), "User A saw another user's activity!")

        actions_a = {item["action"] for item in act_data_a["items"]}
        for expected in ("LOGIN_SUCCESS", "LOGOUT", "FILE_UPLOADED", "FILE_ACCESSED", "FILE_DOWNLOADED", "FILE_SHARED", "PERMISSION_UPDATED", "SHARE_REVOKED", "FILE_DELETED"):
            assert_true(expected in actions_a, f"Missing User A activity {expected} in {actions_a}")

        # Test activity filtering & pagination
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        r_filt = client.get(
            "/api/v1/activities/",
            headers=hdr_a2,
            params={"activity_type": "FILE_UPLOADED", "date_from": today_str, "date_to": today_str, "page": 1, "page_size": 5},
        )
        assert_true(r_filt.status_code == 200 and r_filt.json()["total"] >= 1, "Activity date/type filter failed")
        assert_true(all(it["action"] == "FILE_UPLOADED" for it in r_filt.json()["items"]), "Activity type filter mismatch")

        # User A cannot request scope=all or User B's user_id (IDOR & RBAC)
        assert_true(client.get("/api/v1/activities/", headers=hdr_a2, params={"scope": "all"}).status_code == 403, "User A should get 403 on scope=all")
        assert_true(client.get("/api/v1/activities/", headers=hdr_a2, params={"user_id": user_b_id}).status_code == 403, "User A should get 403 on User B activities")
        print("[LIVE PG TEST] Task 1 Activity Monitoring (all events, filters, pagination, user isolation) PASSED", flush=True)

        # 6. Normal user CANNOT access Admin Audit Logs API or tamper with logs
        assert_true(client.get("/api/v1/audit-logs/", headers=hdr_a2).status_code == 403, "Normal user accessed admin audit logs!")
        assert_true(client.get("/api/v1/audit-logs/", headers=hdr_gst).status_code == 403, "Guest accessed admin audit logs!")
        sample_log_id = act_data_a["items"][0]["id"]
        assert_true(client.delete(f"/api/v1/audit-logs/{sample_log_id}", headers=hdr_a2).status_code == 403, "User delete audit log must fail with 403")
        assert_true(client.patch(f"/api/v1/audit-logs/{sample_log_id}", headers=hdr_a2, json={"action": "TAMPER"}).status_code == 403, "User patch audit log must fail with 403")
        assert_true(client.delete(f"/api/v1/audit-logs/{sample_log_id}", headers=hdr_adm).status_code == 403, "Audit logs must be immutable even for admin")

        # 7. Admin system-wide Activity Monitoring & Admin Audit Logs search/filter/pagination
        r_sys_act = client.get("/api/v1/activities/", headers=hdr_adm, params={"scope": "all", "search": uid, "page_size": 50})
        assert_true(r_sys_act.status_code == 200 and r_sys_act.json()["total"] >= 5, "Admin system activity view failed")

        r_audit = client.get("/api/v1/audit-logs/", headers=hdr_adm, params={"search": uid, "page": 1, "page_size": 50})
        assert_true(r_audit.status_code == 200, f"Admin audit logs failed: {r_audit.text}")
        audit_payload = r_audit.json()
        assert_true(audit_payload["total"] >= 8, f"Expected >= 8 audit rows matching {uid}, got {audit_payload['total']}")

        # Verify all 10 required audit events exist globally in PostgreSQL after this test run
        all_recent = client.get("/api/v1/audit-logs/", headers=hdr_adm, params={"page": 1, "page_size": 100}).json()["items"]
        recorded_types = {it["event_type"] for it in all_recent}
        required_10 = {
            "LOGIN_SUCCESS", "LOGIN_FAILED", "LOGOUT",
            "FILE_UPLOADED", "FILE_DOWNLOADED", "FILE_DELETED",
            "FILE_SHARED", "PERMISSION_UPDATED", "SHARE_REVOKED",
            "UNAUTHORIZED_ACCESS",
        }
        missing = required_10 - recorded_types
        assert_true(not missing, f"Missing required audit events: {missing}")

        # Verify LOGIN_FAILED specifically recorded in PostgreSQL for user_a_email
        r_failed_aud = client.get("/api/v1/audit-logs/", headers=hdr_adm, params={"event_type": "LOGIN_FAILED", "search": user_a_email})
        assert_true(r_failed_aud.status_code == 200 and r_failed_aud.json()["total"] >= 1, "LOGIN_FAILED missing in admin audit logs")

        # Pagination check
        p1 = client.get("/api/v1/audit-logs/", headers=hdr_adm, params={"search": uid, "page": 1, "page_size": 3}).json()
        p2 = client.get("/api/v1/audit-logs/", headers=hdr_adm, params={"search": uid, "page": 2, "page_size": 3}).json()
        assert_true(len(p1["items"]) == 3 and p2["items"][0]["id"] != p1["items"][0]["id"], "Audit pagination overlap")

        # 8. Duplicate guard & sensitive data redaction verification directly in PostgreSQL
        with SessionLocal() as db:
            # Verify sample_log_id still exists untouched after delete/patch attempts
            assert_true(db.query(AuditLog).filter(AuditLog.id == sample_log_id).first() is not None, "Audit row was deleted!")

            fake_req = type("Req", (), {"headers": {}, "client": None, "state": type("St", (), {})()})()
            first = record_event(db, action="PERMISSION_UPDATED", details="Dedup check", user_id=user_a_id, resource="res1", request=fake_req)
            dup = record_event(db, action="PERMISSION_UPDATED", details="Dedup check", user_id=user_a_id, resource="res1", request=fake_req)
            assert_true(first is not None and dup is None, "Duplicate event guard failed within request")

            rows_for_uid = db.query(AuditLog).filter(
                (AuditLog.user_id.in_([user_a_id, user_b_id])) | (AuditLog.username == user_a_email)
            ).all()
            for r in rows_for_uid:
                blob = f"{r.details or ''} {r.resource or ''} {r.username or ''}"
                assert_true(secret_pw not in blob and "WrongPassword999!" not in blob, "Password leaked in audit log!")
                assert_true(tok_a not in blob and tok_a2 not in blob, "JWT leaked in audit log!")
                assert_true(secret_file_body.decode("utf-8") not in blob, "File contents leaked in audit log!")

        print("[LIVE PG TEST] Task 2 Audit Logging (all 10 required events, immutability, RBAC, redaction, pagination) PASSED", flush=True)
        print("\nALL MILESTONE 3 TASK 1 & TASK 2 LIVE POSTGRESQL TESTS PASSED!", flush=True)

    finally:
        if uploaded_stored_name:
            try:
                get_s3_storage_provider().delete_file(uploaded_stored_name)
            except Exception:
                pass
        with SessionLocal() as db:
            uid_rows = [u.id for u in db.query(User).filter(User.email.in_([user_a_email, user_b_email])).all()]
            if uid_rows:
                db.query(AuditLog).filter(AuditLog.user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(RevokedToken).filter(RevokedToken.user_id.in_(uid_rows)).delete(synchronize_session=False)
                for fobj in db.query(File).filter(File.owner_id.in_(uid_rows)).all():
                    db.query(FilePermission).filter(FilePermission.file_id == fobj.id).delete()
                    db.delete(fobj)
                db.query(Folder).filter(Folder.owner_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(User).filter(User.id.in_(uid_rows)).delete(synchronize_session=False)
            db.query(AuditLog).filter(AuditLog.username.in_([user_a_email, user_b_email])).delete(synchronize_session=False)
            db.commit()


if __name__ == "__main__":
    run_milestone3_tests()
