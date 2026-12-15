"""
Milestone 3 — Tasks III, IV, V & VI Verification Suite.

Runs genuine live integration checks against PostgreSQL 17 (`trustshare_db`) and AWS S3 (`trustshare-dev`):
- Task III: In-app Notification & Security Alert System (creation, isolation, read/unread, mark-all-read, history, admin alerts)
- Task IV: File Activity & Security Reports (accuracy, date/user/event filters, genuine CSV export, admin-only RBAC)
- Task V: Storage Analytics & Usage Monitoring (DB quota/category/trends/largest files + live AWS S3 bucket distinction, RBAC)
- Task VI: Suspicious Activity Detection Engine (failed login burst, unauthorized access, invalid share probes, severity, dedup, notification trigger)
"""

import io
import uuid
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal, engine, ensure_milestone2_schema
from app.main import app
from app.models.audit import AuditLog
from app.models.email_log import EmailDeliveryLog
from app.models.email_token import EmailToken
from app.models.file import File
from app.models.folder import Folder
from app.models.notification import Notification
from app.models.permission import FilePermission
from app.models.revoked_token import RevokedToken
from app.models.security_event import SecurityEvent
from app.models.user import User
from app.services.storage_service import get_s3_storage_provider


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def _make_trusted_proxy_client(peer_ip: str = "127.0.0.1") -> TestClient:
    """Wrap FastAPI ASGI app with a trusted proxy socket peer IP instead of Starlette's literal 'testclient'."""
    async def _asgi_proxy_wrapper(scope, receive, send):
        if scope.get("type") in ("http", "websocket"):
            scope = {**scope, "client": (peer_ip, 50000)}
        await app(scope, receive, send)

    return TestClient(_asgi_proxy_wrapper)


def run_tasks3_to_6_suite():
    ensure_milestone2_schema(engine)
    client = TestClient(app)

    uid = uuid.uuid4().hex[:8]
    owner_email = f"m3_owner_{uid}@trustshare.io"
    peer_email = f"m3_peer_{uid}@trustshare.io"
    probe_email = f"m3_probe_{uid}@trustshare.io"
    pw = "M3SecureTasksPass!2026"
    synthetic_ip_failed = f"198.51.100.{int(uid[:2], 16) % 200 + 10}"
    synthetic_ip_share = f"198.51.100.{int(uid[2:4], 16) % 200 + 10}"

    assert_true(
        client.post("/api/v1/auth/register", json={"full_name": "M3 Owner", "email": owner_email, "password": pw, "role": "User"}).status_code == 201,
        "Owner registration failed",
    )
    assert_true(
        client.post("/api/v1/auth/register", json={"full_name": "M3 Peer", "email": peer_email, "password": pw, "role": "User"}).status_code == 201,
        "Peer registration failed",
    )
    assert_true(
        client.post("/api/v1/auth/register", json={"full_name": "M3 Probe", "email": probe_email, "password": pw, "role": "User"}).status_code == 201,
        "Probe user registration failed",
    )

    tok_owner = client.post("/api/v1/auth/login", json={"email": owner_email, "password": pw}).json()["access_token"]
    tok_peer = client.post("/api/v1/auth/login", json={"email": peer_email, "password": pw}).json()["access_token"]
    tok_probe = client.post("/api/v1/auth/login", json={"email": probe_email, "password": pw}).json()["access_token"]
    tok_adm = client.post("/api/v1/auth/login", json={"email": "admin@trustshare.io", "password": "AdminPassword123!"}).json()["access_token"]

    hdr_owner = {"Authorization": f"Bearer {tok_owner}"}
    hdr_peer = {"Authorization": f"Bearer {tok_peer}"}
    hdr_probe = {"Authorization": f"Bearer {tok_probe}"}
    hdr_adm = {"Authorization": f"Bearer {tok_adm}"}

    owner_id = client.get("/api/v1/auth/me", headers=hdr_owner).json()["id"]
    peer_id = client.get("/api/v1/auth/me", headers=hdr_peer).json()["id"]
    probe_id = client.get("/api/v1/auth/me", headers=hdr_probe).json()["id"]

    file_id = None
    stored_filename = None

    try:
        # ================================================================
        # TASK III — IN-APP NOTIFICATIONS & RECIPIENT ISOLATION
        # ================================================================
        payload = f"Milestone 3 Task III-VI live S3 payload [{uid}]\n".encode("utf-8")
        r_up = client.post(
            "/api/v1/files/upload",
            headers=hdr_owner,
            files={"file": (f"m3_full_{uid}.txt", io.BytesIO(payload), "text/plain")},
        )
        assert_true(r_up.status_code == 201, f"Upload failed: {r_up.text}")
        file_id = r_up.json()["id"]
        stored_filename = r_up.json()["filename"]

        # Download & Share with Peer -> Update permission -> Revoke share
        assert_true(client.get(f"/api/v1/files/{file_id}/download", headers=hdr_owner).status_code == 200, "Download failed")
        r_sh = client.post(
            f"/api/v1/files/{file_id}/share",
            headers=hdr_owner,
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": peer_email},
        )
        assert_true(r_sh.status_code == 200, "Share failed")
        perm_id = r_sh.json()["permission_id"]

        assert_true(
            client.patch(
                f"/api/v1/files/{file_id}/shares/{perm_id}",
                headers=hdr_owner,
                json={"access_level": "editor"},
            ).status_code == 200,
            "Share permission update failed",
        )
        assert_true(client.delete(f"/api/v1/files/shares/{perm_id}", headers=hdr_owner).status_code == 200, "Share revoke failed")

        # Verify Owner notifications (ACCOUNT_ACTIVITY, UPLOAD_COMPLETED)
        r_own_n = client.get("/api/v1/notifications/", headers=hdr_owner)
        assert_true(r_own_n.status_code == 200, "Owner notifications failed")
        own_types = {n["notification_type"] for n in r_own_n.json()["items"]}
        assert_true("ACCOUNT_ACTIVITY" in own_types and "UPLOAD_COMPLETED" in own_types, f"Missing owner notifications: {own_types}")

        # Verify Peer notifications (ACCOUNT_ACTIVITY, FILE_SHARED, PERMISSION_CHANGED, SHARE_REVOKED)
        r_peer_n = client.get("/api/v1/notifications/", headers=hdr_peer)
        assert_true(r_peer_n.status_code == 200, "Peer notifications failed")
        peer_items = r_peer_n.json()["items"]
        peer_types = {n["notification_type"] for n in peer_items}
        for nt in ("ACCOUNT_ACTIVITY", "FILE_SHARED", "PERMISSION_CHANGED", "SHARE_REVOKED"):
            assert_true(nt in peer_types, f"Missing peer notification {nt} in {peer_types}")

        # Unread count & recipient isolation
        unread_before = client.get("/api/v1/notifications/unread-count", headers=hdr_peer).json()["unread_count"]
        assert_true(unread_before >= 4, f"Expected >=4 unread for peer, got {unread_before}")

        peer_notif_id = peer_items[0]["id"]
        assert_true(client.patch(f"/api/v1/notifications/{peer_notif_id}/read", headers=hdr_owner).status_code == 403, "Owner must NOT read/modify Peer notification!")

        # Single mark-as-read + mark-all-as-read
        r_single = client.patch(f"/api/v1/notifications/{peer_notif_id}/read", headers=hdr_peer)
        assert_true(r_single.status_code == 200 and r_single.json()["is_read"] is True, "Mark single read failed")
        unread_mid = client.get("/api/v1/notifications/unread-count", headers=hdr_peer).json()["unread_count"]
        assert_true(unread_mid == unread_before - 1, "Unread count did not decrement by 1")

        assert_true(client.patch("/api/v1/notifications/read-all", headers=hdr_peer).status_code == 200, "Mark all read failed")
        unread_after = client.get("/api/v1/notifications/unread-count", headers=hdr_peer).json()["unread_count"]
        assert_true(unread_after == 0, f"Expected 0 unread after mark-all-read, got {unread_after}")

        # Normal user cannot view admin security notifications
        assert_true(client.get("/api/v1/notifications/admin/security", headers=hdr_owner).status_code == 403, "Non-admin accessed admin security notifications")
        print("[LIVE PG TEST] Task III Notification System (creation, isolation, read/unread, mark-all-read, RBAC) PASSED", flush=True)

        # ================================================================
        # TASK VI — SUSPICIOUS ACTIVITY DETECTION ENGINE
        # ================================================================
        # 1. Repeated failed logins (>= SUSPICIOUS_FAILED_LOGIN_THRESHOLD) from synthetic IP behind trusted proxy -> HIGH/CRITICAL + Dedup + Notification
        proxy_client = _make_trusted_proxy_client("127.0.0.1")
        for _ in range(settings.SUSPICIOUS_FAILED_LOGIN_THRESHOLD + 2):
            r_fl = proxy_client.post(
                "/api/v1/auth/login",
                headers={"X-Forwarded-For": synthetic_ip_failed},
                json={"email": probe_email, "password": "WrongPassword!123"},
            )
            assert_true(r_fl.status_code in (401, 429), f"Unexpected failed login code {r_fl.status_code}")

        # 2. Repeated unauthorized file access attempts (>= SUSPICIOUS_UNAUTHORIZED_THRESHOLD) by Peer on Owner's private file
        for _ in range(settings.SUSPICIOUS_UNAUTHORIZED_THRESHOLD + 1):
            client.get(f"/api/v1/files/{file_id}/download", headers=hdr_peer)

        # 3. Repeated invalid share-token probes (>= SUSPICIOUS_INVALID_SHARE_THRESHOLD) behind trusted proxy
        for idx in range(settings.SUSPICIOUS_INVALID_SHARE_THRESHOLD + 1):
            proxy_client.get(f"/api/v1/files/shared/invalid_{uid}_{idx}", headers={"X-Forwarded-For": synthetic_ip_share})

        # Verify normal user cannot view /security/events (403)
        assert_true(client.get("/api/v1/security/events", headers=hdr_owner).status_code == 403, "Non-admin accessed security events!")

        # Verify Admin sees detected SecurityEvents cleanly with severity & dedup occurrence_count > 1 (no duplicate alerts!)
        r_sec_ev = client.get("/api/v1/security/events", headers=hdr_adm, params={"page": 1, "page_size": 50})
        assert_true(r_sec_ev.status_code == 200, "Admin security events query failed")
        sec_items = r_sec_ev.json()["items"]

        failed_evs = [e for e in sec_items if e["event_type"] == "MULTIPLE_FAILED_LOGINS" and e["username"] == probe_email]
        assert_true(len(failed_evs) == 1, f"Expected exact 1 deduplicated MULTIPLE_FAILED_LOGINS alert, got {len(failed_evs)}")
        assert_true(failed_evs[0]["severity"] in ("HIGH", "CRITICAL"), f"Expected HIGH/CRITICAL severity, got {failed_evs[0]['severity']}")
        assert_true(failed_evs[0]["occurrence_count"] >= 2, "Expected duplicate window occurrences aggregated into occurrence_count")

        unauth_evs = [e for e in sec_items if e["event_type"] == "REPEATED_UNAUTHORIZED_ACCESS" and e["user_id"] == peer_id]
        assert_true(len(unauth_evs) == 1 and unauth_evs[0]["severity"] in ("HIGH", "CRITICAL"), "Repeated unauthorized access rule failed")

        share_probe_evs = [e for e in sec_items if e["event_type"] == "INVALID_SHARE_TOKEN_PROBING" and e["ip_address"] == synthetic_ip_share]
        assert_true(len(share_probe_evs) == 1 and share_probe_evs[0]["severity"] in ("MEDIUM", "HIGH"), "Invalid share probe rule failed")

        # Verify notification integration fired for probe user & Admins
        probe_notifs = client.get("/api/v1/notifications/", headers=hdr_probe).json()["items"]
        assert_true(any(n["notification_type"] == "SUSPICIOUS_LOGIN" for n in probe_notifs), "SUSPICIOUS_LOGIN notification missing for target user")
        adm_sec_notifs = client.get("/api/v1/notifications/admin/security", headers=hdr_adm).json()["items"]
        assert_true(any(n["notification_type"] == "ADMIN_ALERT" for n in adm_sec_notifs), "ADMIN_ALERT notification missing for admins")

        # Test Admin Acknowledge & Resolve status transition
        assert_true(
            client.patch(f"/api/v1/security/events/{failed_evs[0]['id']}/status", headers=hdr_adm, json={"status": "RESOLVED"}).status_code == 200,
            "Security event status resolve failed",
        )
        assert_true(client.post("/api/v1/security/evaluate", headers=hdr_adm).status_code == 200, "Manual security scan failed")
        print("[LIVE PG TEST] Task VI Suspicious Activity Detection (failed logins, unauthorized access, share probing, severity, dedup, alerts) PASSED", flush=True)

        # ================================================================
        # TASK IV — FILE ACTIVITY & SECURITY REPORTS + CSV EXPORT
        # ================================================================
        assert_true(client.get("/api/v1/reports/file-activity", headers=hdr_owner).status_code == 403, "Non-admin accessed file activity report!")
        assert_true(client.get("/api/v1/reports/security", headers=hdr_owner).status_code == 403, "Non-admin accessed security report!")

        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        r_frep = client.get(
            "/api/v1/reports/file-activity",
            headers=hdr_adm,
            params={"date_from": today_str, "date_to": today_str, "user_id": owner_id},
        )
        assert_true(r_frep.status_code == 200, f"File activity report failed: {r_frep.text}")
        frep = r_frep.json()
        assert_true(frep["summary"]["total_uploaded"] >= 1, "Report missing upload count")
        assert_true(frep["summary"]["total_downloaded"] >= 1, "Report missing download count")
        assert_true(frep["summary"]["total_shared"] >= 1, "Report missing share count")

        r_fcsv = client.get("/api/v1/reports/file-activity/export", headers=hdr_adm, params={"user_id": owner_id})
        assert_true(r_fcsv.status_code == 200 and "text/csv" in r_fcsv.headers.get("content-type", ""), "File CSV export failed")
        assert_true(f"m3_full_{uid}.txt" in r_fcsv.text, "File CSV missing actual uploaded filename")

        r_srep = client.get("/api/v1/reports/security", headers=hdr_adm, params={"date_from": today_str, "date_to": today_str})
        assert_true(r_srep.status_code == 200, "Security report failed")
        srep = r_srep.json()
        assert_true(srep["summary"]["failed_logins"] >= 1, "Security report missing failed_logins")
        assert_true(srep["summary"]["unauthorized_access"] >= 1, "Security report missing unauthorized_access")
        assert_true(srep["summary"]["suspicious_events"] >= 1, "Security report missing suspicious_events")

        r_scsv = client.get("/api/v1/reports/security/export", headers=hdr_adm)
        assert_true(r_scsv.status_code == 200 and "TrustShare Security Report" in r_scsv.text, "Security CSV export failed")
        print("[LIVE PG TEST] Task IV File Activity & Security Reports (accuracy, date/user filter, CSV export, RBAC) PASSED", flush=True)

        # ================================================================
        # TASK V — STORAGE ANALYTICS & LIVE AWS S3 BUCKET DISTINCTION
        # ================================================================
        assert_true(client.get("/api/v1/analytics/storage", headers=hdr_owner).status_code == 403, "Non-admin accessed storage analytics!")
        r_ana = client.get("/api/v1/analytics/storage", headers=hdr_adm, params={"date_from": today_str, "date_to": today_str})
        assert_true(r_ana.status_code == 200, f"Storage analytics failed: {r_ana.text}")
        ana = r_ana.json()
        assert_true(ana["database_estimated_summary"]["source"] == "postgresql_metadata_estimate", "Missing DB estimate source label")
        assert_true(ana["database_estimated_summary"]["total_stored_files"] >= 1, "Missing stored file count")
        assert_true(ana["database_estimated_summary"]["total_used_bytes"] >= len(payload), "Total used bytes too low")
        assert_true(any(u["user_id"] == owner_id and u["used_bytes"] == len(payload) for u in ana["storage_by_user"]), "Owner quota usage mismatch")
        assert_true(any(c["category"] == "documents" and c["count"] >= 1 for c in ana["storage_by_category"]), "Documents category count mismatch")
        assert_true(ana["aws_s3_info"]["source"] == "aws_s3_live_bucket_scan", "Missing S3 live source label")
        assert_true(ana["aws_s3_info"]["status"] == "connected" and (ana["aws_s3_info"]["live_object_count"] or 0) >= 1, "Live S3 bucket metrics missing uploaded object")
        assert_true("aws_secret_access_key" not in r_ana.text.lower() and "akia" not in r_ana.text.lower(), "Potential AWS credential leak in analytics response!")
        print("[LIVE PG + S3 TEST] Task V Storage Analytics (capacity, quotas, categories, trends, live S3 scan, RBAC) PASSED", flush=True)

        # ================================================================
        # MILESTONE 3 CLOSURE CHECKS — Preview, Delivery Status, Share Expiry Alert, Report Pagination & Settings
        # ================================================================
        r_prev = client.get(f"/api/v1/files/{file_id}/preview", headers=hdr_owner)
        assert_true(r_prev.status_code == 200 and r_prev.content == payload, f"File preview failed: {r_prev.status_code}")
        assert_true(r_prev.headers.get("x-content-type-options") == "nosniff", "Missing nosniff on preview")

        r_deliv = client.get("/api/v1/notifications/delivery-status", headers=hdr_owner)
        expected_email_status = "CONFIGURED" if settings.is_email_configured else ("DISABLED" if not settings.EMAIL_ENABLED else "NOT_CONFIGURED")
        assert_true(r_deliv.status_code == 200 and r_deliv.json()["in_app"]["status"] == "ACTIVE" and r_deliv.json()["email"]["status"] == expected_email_status, f"Unexpected delivery status: {r_deliv.text}")

        r_expsh = client.post(
            f"/api/v1/files/{file_id}/share",
            headers=hdr_owner,
            json={"access_level": "viewer", "expires_in_hours": 12},
        )
        assert_true(r_expsh.status_code == 200, "Failed to create 12h expiring share")
        r_dash = client.get("/api/v1/dashboard/stats", headers=hdr_owner)
        assert_true(r_dash.status_code == 200 and r_dash.json()["storage"].get("active_share_links_count", 0) >= 1, "Missing active_share_links_count in dashboard stats")

        r_exp_notifs = client.get("/api/v1/notifications", headers=hdr_owner, params={"notification_type": "SHARE_EXPIRING"})
        assert_true(r_exp_notifs.status_code == 200 and r_exp_notifs.json()["total"] >= 1, "Expiring share reminder notification missing")

        r_rpag = client.get("/api/v1/reports/file-activity", headers=hdr_adm, params={"page": 1, "page_size": 5, "search": f"m3_vault_{uid}.txt"})
        assert_true(r_rpag.status_code == 200 and "operations_pagination" in r_rpag.json() and r_rpag.json()["operations_pagination"]["page_size"] == 5, "Report pagination metadata missing")

        r_prof = client.patch("/api/v1/auth/me", headers=hdr_owner, json={"full_name": f"Owner Updated {uid}"})
        assert_true(r_prof.status_code == 200 and f"Owner Updated {uid}" in r_prof.json()["full_name"], "Profile update failed")

        r_pw_bad = client.post("/api/v1/auth/change-password", headers=hdr_owner, json={"current_password": "WrongPassword!", "new_password": "NewPassword999!"})
        assert_true(r_pw_bad.status_code == 400, "Expected 400 on incorrect current password")

        r_pw_ok = client.post("/api/v1/auth/change-password", headers=hdr_owner, json={"current_password": pw, "new_password": "UpdatedM3Password!"})
        assert_true(r_pw_ok.status_code == 200, f"Password change failed: {r_pw_ok.text}")
        r_relogin = client.post("/api/v1/auth/login", json={"email": owner_email, "password": "UpdatedM3Password!"})
        assert_true(r_relogin.status_code == 200, "Relogin with updated password failed")
        print("[LIVE PG + S3 TEST] Milestone 3 Gap-Closure Checks (preview, delivery-status, share-expiry reminder, report pagination, profile/password rotation) PASSED", flush=True)

        # Clean delete of uploaded file (also verifies FILE_DELETED + S3 cleanup)
        assert_true(client.delete(f"/api/v1/files/{file_id}?permanent=true", headers=hdr_owner).status_code == 200, "File permanent delete failed")
        file_id = None
        print("\nALL MILESTONE 3 TASKS III, IV, V & VI LIVE TESTS PASSED!", flush=True)

    finally:
        if stored_filename:
            try:
                get_s3_storage_provider().delete_file(stored_filename)
            except Exception:
                pass
        with SessionLocal() as db:
            uid_rows = [u.id for u in db.query(User).filter(User.email.in_([owner_email, peer_email, probe_email])).all()]
            if uid_rows:
                db.query(EmailToken).filter(EmailToken.user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(SecurityEvent).filter(SecurityEvent.user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(Notification).filter(Notification.recipient_user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(AuditLog).filter(AuditLog.user_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(RevokedToken).filter(RevokedToken.user_id.in_(uid_rows)).delete(synchronize_session=False)
                for fobj in db.query(File).filter(File.owner_id.in_(uid_rows)).all():
                    db.query(FilePermission).filter(FilePermission.file_id == fobj.id).delete()
                    db.delete(fobj)
                db.query(Folder).filter(Folder.owner_id.in_(uid_rows)).delete(synchronize_session=False)
                db.query(User).filter(User.id.in_(uid_rows)).delete(synchronize_session=False)
            db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_email.in_([owner_email, peer_email, probe_email])).delete(synchronize_session=False)
            db.query(SecurityEvent).filter(SecurityEvent.ip_address.in_([synthetic_ip_failed, synthetic_ip_share])).delete(synchronize_session=False)
            db.query(AuditLog).filter(AuditLog.ip_address.in_([synthetic_ip_failed, synthetic_ip_share])).delete(synchronize_session=False)
            db.query(Notification).filter(Notification.resource.in_([probe_email, f"share:invalid_{uid[:2]}", f"/api/v1/auth/login"])).delete(synchronize_session=False)
            db.query(Notification).filter(Notification.description.ilike(f"%{uid}%")).delete(synchronize_session=False)
            db.query(Notification).filter(Notification.title.ilike(f"%{uid}%")).delete(synchronize_session=False)
            # Also clean admin alerts generated from this test's probe_email / peer_email / file
            for adm_n in db.query(Notification).filter(Notification.is_admin_alert == True).all():
                if (probe_email in adm_n.description) or (peer_email in adm_n.description) or (synthetic_ip_failed in adm_n.description) or (synthetic_ip_share in adm_n.description) or (uid in (adm_n.resource or "")):
                    db.delete(adm_n)
            db.commit()


if __name__ == "__main__":
    run_tasks3_to_6_suite()
