"""
Comprehensive Backend, Security, and Database Integration Test Suite for TrustShare Milestone 2.
Executes real HTTP requests against the running FastAPI backend server (http://127.0.0.1:8000).
"""

import hashlib
import os
import sys
import uuid
import httpx

from app.core.database import SessionLocal
from app.models.user import User

BASE_URL = os.getenv("TRUSTSHARE_API_URL", "http://127.0.0.1:8000/api/v1")
STORAGE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "storage_root"))


def assert_eq(actual, expected, msg):
    if actual != expected:
        raise AssertionError(f"{msg}: expected {expected!r}, got {actual!r}")


def run_suite():
    print("==================================================================", flush=True)
    print("TrustShare Milestone 2 – Comprehensive API, Crypto & Security Suite", flush=True)
    print("==================================================================", flush=True)

    run_uid = uuid.uuid4().hex[:8]
    client = httpx.Client(base_url=BASE_URL, timeout=30.0)
    owner_email = f"m2_owner_{run_uid}@trustshare.io"
    peer_email = f"m2_peer_{run_uid}@trustshare.io"
    pw = "Milestone2SecurePass!"

    created_file_ids = []
    created_folder_ids = []
    owner_token = None

    try:
        # 1. Health, Database Diagnostics & Security Headers
        r = client.get("/health/databases")
        assert_eq(r.status_code, 200, "Health endpoint status")
        assert_eq(r.headers.get("x-content-type-options"), "nosniff", "X-Content-Type-Options header")
        assert_eq(r.headers.get("x-frame-options"), "DENY", "X-Frame-Options header")
        data = r.json()
        assert data["encryption"]["enabled"] is True
        assert data["encryption"]["algorithm"] == "AES-256-GCM"
        assert data["encryption"]["key_ready"] is True
        assert data["databases"]["relational_postgresql"]["status"] == "connected"
        print("✔ [1/12] Database Health, Encryption Readiness (AES-256-GCM) & Security Headers Passed", flush=True)

        # 2. Unauthorized Access & Invalid Token Rejection
        assert_eq(client.get("/files/").status_code, 401, "Unauthenticated files access")
        assert_eq(
            client.get("/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"}).status_code,
            401,
            "Invalid JWT rejection",
        )
        print("✔ [2/12] Unauthenticated & Invalid JWT Token Rejection (401) Passed", flush=True)

        # 3. Register/Login Owner & Peer Users
        for em, nm in [(owner_email, "M2 Owner QA"), (peer_email, "M2 Peer QA")]:
            reg = client.post("/auth/register", json={"email": em, "full_name": nm, "password": pw, "role": "User"})
            assert reg.status_code in (201, 400), f"Unexpected register response: {reg.text}"

        login_owner = client.post("/auth/login", json={"email": owner_email, "password": pw})
        assert_eq(login_owner.status_code, 200, "Owner login")
        owner_token = login_owner.json()["access_token"]

        login_peer = client.post("/auth/login", json={"email": peer_email, "password": pw})
        assert_eq(login_peer.status_code, 200, "Peer login")
        peer_token = login_peer.json()["access_token"]
        peer_id = login_peer.json()["user"]["id"]

        owner_headers = {"Authorization": f"Bearer {owner_token}"}
        peer_headers = {"Authorization": f"Bearer {peer_token}"}
        print("✔ [3/12] Registration & JWT Bearer Login Passed", flush=True)

        # 4. JWT Logout Token Revocation Check
        temp_login = client.post("/auth/login", json={"email": owner_email, "password": pw})
        temp_tok = temp_login.json()["access_token"]
        temp_hdr = {"Authorization": f"Bearer {temp_tok}"}
        assert_eq(client.get("/auth/me", headers=temp_hdr).status_code, 200, "Token works pre-logout")
        assert_eq(client.post("/auth/logout", headers=temp_hdr).status_code, 200, "Logout endpoint")
        assert_eq(client.get("/auth/me", headers=temp_hdr).status_code, 401, "Revoked token rejected post-logout")
        print("✔ [4/12] JWT Logout Revocation Enforcement Verified", flush=True)

        # 5. Guest Read-Only RBAC & Admin Route Guard
        guest_login = client.post("/auth/login", json={"email": "guest@trustshare.io", "password": "GuestPassword123!"})
        assert_eq(guest_login.status_code, 200, "Seeded Guest login")
        guest_hdr = {"Authorization": f"Bearer {guest_login.json()['access_token']}"}
        assert_eq(
            client.post("/folders/", json={"name": "BlockedGuestFolder"}, headers=guest_hdr).status_code,
            403,
            "Guest folder create blocked",
        )
        assert_eq(
            client.post(
                "/files/upload",
                files={"file": ("guest.txt", b"no write", "text/plain")},
                headers=guest_hdr,
            ).status_code,
            403,
            "Guest upload blocked",
        )
        assert_eq(client.get("/auth/users", headers=owner_headers).status_code, 403, "Non-admin user list blocked")
        print("✔ [5/12] Guest Read-Only & Non-Admin Governance RBAC Guards (403) Verified", flush=True)

        # 6. File Validation & Encrypted Upload (AES-256-GCM at Rest + SHA-256)
        bad_up = client.post(
            "/files/upload",
            files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
            headers=owner_headers,
        )
        assert_eq(bad_up.status_code, 400, "Executable upload blocked")

        plaintext = b"TrustShare Milestone 2 AES-256-GCM confidentiality & integrity test payload.\n"
        expected_sha = hashlib.sha256(plaintext).hexdigest()
        up = client.post(
            "/files/upload",
            files={"file": ("m2_secret_doc.txt", plaintext, "text/plain")},
            headers=owner_headers,
        )
        assert_eq(up.status_code, 201, f"Encrypted upload: {up.text}")
        f_meta = up.json()
        file_id = f_meta["id"]
        created_file_ids.append(file_id)
        assert f_meta["is_encrypted"] is True
        assert_eq(f_meta["encryption_algorithm"], "AES-256-GCM", "Encryption algorithm metadata")
        assert_eq(f_meta["file_hash"], expected_sha, "Plaintext SHA-256 digest stored")

        if f_meta.get("storage_provider") == "s3":
            from app.services.storage_service import get_s3_storage_provider

            s3p = get_s3_storage_provider()
            raw_obj = s3p._get_client().get_object(
                Bucket=s3p.bucket_name,
                Key=s3p._object_key(f_meta["filename"]),
            )
            raw_disk = raw_obj["Body"].read()
            assert_eq(raw_obj.get("ServerSideEncryption"), "AES256", "S3 SSE-AES256 header")
        else:
            disk_path = os.path.join(STORAGE_DIR, f_meta["filename"])
            assert os.path.exists(disk_path), "Encrypted blob exists on disk"
            with open(disk_path, "rb") as df:
                raw_disk = df.read()
        assert raw_disk.startswith(b"TSENC1"), "Envelope magic header TSENC1 present in stored payload"
        assert plaintext not in raw_disk, "Plaintext must NOT appear unencrypted in storage"
        print(f"✔ [6/12] File Extension Filter & AES-256-GCM At-Rest Encryption ({f_meta.get('storage_provider', 'local').upper()}) Verified", flush=True)

        # 7. Download Decryption, Integrity Endpoint & Tamper Detection
        dl = client.get(f"/files/{file_id}/download", headers=owner_headers)
        assert_eq(dl.status_code, 200, "Decrypted download status")
        assert_eq(dl.content, plaintext, "Decrypted download matches original plaintext")

        ver = client.post(f"/files/{file_id}/verify", headers=owner_headers)
        assert_eq(ver.status_code, 200, "Verify integrity endpoint")
        ver_data = ver.json()
        assert ver_data["integrity_verified"] is True
        assert ver_data["encryption_verified"] is True
        assert_eq(ver_data["computed_hash"], expected_sha, "Verified hash matches SHA-256")
        print("✔ [7/12] On-the-Fly Decryption Download & Integrity Verification Passed", flush=True)

        # 8. Cross-User Unauthorized Access Blocked
        assert_eq(client.get(f"/files/{file_id}/download", headers=peer_headers).status_code, 404, "Peer cannot download private file")
        assert_eq(client.delete(f"/files/{file_id}", headers=peer_headers).status_code, 403, "Peer cannot delete private file")
        print("✔ [8/12] Private File Cross-User Access Isolation Verified", flush=True)

        # 9. Folder Move, File Rename, Soft-Delete & Trash Restore
        fld = client.post("/folders/", json={"name": f"M2 Test Folder {run_uid}", "color_code": "#15803D"}, headers=owner_headers)
        assert_eq(fld.status_code, 201, "Create folder")
        folder_id = fld.json()["id"]
        created_folder_ids.append(folder_id)

        ren = client.patch(
            f"/files/{file_id}",
            json={"original_name": "m2_renamed_doc.txt", "folder_id": folder_id},
            headers=owner_headers,
        )
        assert_eq(ren.status_code, 200, "Rename & move folder")
        assert_eq(ren.json()["original_name"], "m2_renamed_doc.txt", "Renamed filename")
        assert_eq(ren.json()["folder_id"], folder_id, "Moved folder_id")

        assert_eq(client.delete(f"/files/{file_id}", headers=owner_headers).status_code, 200, "Soft delete to trash")
        rest = client.patch(f"/files/{file_id}", json={"is_trashed": False}, headers=owner_headers)
        assert_eq(rest.status_code, 200, "Restore from trash")
        assert rest.json()["is_trashed"] is False
        print("✔ [9/12] File Rename, Move Folder, Soft Delete & Trash Restore Passed", flush=True)

        # 10. Direct User Share, Shared-with-Me, Public Token Download & Revocation
        sh = client.post(
            f"/files/{file_id}/share",
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": peer_email},
            headers=owner_headers,
        )
        assert_eq(sh.status_code, 200, "Share file with peer")
        sh_data = sh.json()
        share_token = sh_data["share_token"]
        perm_id = sh_data["permission_id"]

        swm = client.get("/files/shared-with-me", headers=peer_headers)
        assert_eq(swm.status_code, 200, "Shared-with-me endpoint")
        assert any(item["file"]["id"] == file_id for item in swm.json()), "Shared file visible in peer Shared-with-Me"

        pub_meta = client.get(f"/files/shared/{share_token}")
        assert_eq(pub_meta.status_code, 200, "Public share metadata")
        assert_eq(pub_meta.json()["encryption_algorithm"], "AES-256-GCM", "Public share reports encryption")

        pub_dl = client.get(f"/files/shared/{share_token}", params={"download": "true"})
        assert_eq(pub_dl.status_code, 200, "Public share decrypted download")
        assert_eq(pub_dl.content, plaintext, "Public share download matches plaintext")

        shares_list = client.get(f"/files/{file_id}/shares", headers=owner_headers)
        assert_eq(shares_list.status_code, 200, "Owner list shares")
        assert any(s["id"] == perm_id and not s["is_revoked"] for s in shares_list.json())

        rev = client.delete(f"/files/shares/{perm_id}", headers=owner_headers)
        assert_eq(rev.status_code, 200, "Revoke share link")
        assert_eq(client.get(f"/files/shared/{share_token}").status_code, 410, "Revoked share link rejected (410)")
        print("✔ [10/12] User Sharing, Shared-with-Me, Public Decrypted Link & Revocation Passed", flush=True)

        # 11. Admin Governance (User Status Toggle & System Audit Logs)
        adm = client.post("/auth/login", json={"email": "admin@trustshare.io", "password": "AdminPassword123!"})
        assert_eq(adm.status_code, 200, "Seeded Admin login")
        adm_hdr = {"Authorization": f"Bearer {adm.json()['access_token']}"}

        assert_eq(client.get("/auth/users", headers=adm_hdr).status_code, 200, "Admin list users")
        logs_res = client.get("/auth/audit-logs", params={"action": "INTEGRITY_VERIFY"}, headers=adm_hdr)
        assert_eq(logs_res.status_code, 200, "Admin audit logs query")
        assert len(logs_res.json()) >= 1, "INTEGRITY_VERIFY event recorded in audit log"

        # Deactivate peer -> confirm login rejected -> re-activate peer
        dis = client.patch(f"/auth/users/{peer_id}/status", json={"is_active": False}, headers=adm_hdr)
        assert_eq(dis.status_code, 200, "Admin disable user")
        blocked_login = client.post("/auth/login", json={"email": peer_email, "password": pw})
        assert_eq(blocked_login.status_code, 403, "Disabled user blocked on login")
        ena = client.patch(f"/auth/users/{peer_id}/status", json={"is_active": True}, headers=adm_hdr)
        assert_eq(ena.status_code, 200, "Admin re-enable user")
        print("✔ [11/12] Admin Governance (User List, Audit Filter, Disable/Enable Account) Passed", flush=True)

        # 12. Login Brute-Force Rate Limiting (Isolated Synthetic IP/Email Key)
        rate_email = f"ratelimit_probe_{run_uid}@trustshare.io"
        hit_429 = False
        for _ in range(18):
            rl = client.post("/auth/login", json={"email": rate_email, "password": "WrongPassword!"})
            if rl.status_code == 429:
                hit_429 = True
                break
        assert hit_429, "Expected HTTP 429 after repeated failed login attempts"
        print("✔ [12/12] Login Brute-Force Rate Limiting (429 Too Many Requests) Verified", flush=True)

        print("\n==================================================================", flush=True)
        print("ALL 12/12 MILESTONE 2 INTEGRATION & SECURITY CHECKS PASSED!", flush=True)
        print("==================================================================", flush=True)

    finally:
        # Clean up test artifacts using owner token + remove ephemeral test users
        if owner_token:
            oh = {"Authorization": f"Bearer {owner_token}"}
            for fid in created_file_ids:
                try:
                    client.delete(f"/files/{fid}", params={"permanent": "true"}, headers=oh)
                except Exception:
                    pass
            for fold_id in created_folder_ids:
                try:
                    client.delete(f"/folders/{fold_id}", headers=oh)
                except Exception:
                    pass
        try:
            with SessionLocal() as db:
                db.query(User).filter(User.email.in_([owner_email, peer_email])).delete(synchronize_session=False)
                db.commit()
        except Exception:
            pass
        client.close()


if __name__ == "__main__":
    run_suite()
