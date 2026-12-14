"""
TrustShare Milestone 2 — Real AWS S3, PostgreSQL, Encryption, RBAC & Mock Fallback Verification Suite.

Clearly separates:
  [REAL INTEGRATION]  Live PostgreSQL 17 (`trustshare_db`) + Live AWS STS / S3 (`trustshare-dev`, `trustshare-cibi-k-2026-files`)
  [MOCK UNIT TEST]    Offline protocol/helper verification for unavailable local services (MongoDB/Redis) and Stubber S3 unit check
"""

import hashlib
import io
import uuid
from datetime import datetime, timedelta, timezone

import boto3
import botocore.stub
import httpx
from botocore.config import Config as BotoConfig
from botocore.exceptions import ClientError
from botocore.response import StreamingBody
from botocore.stub import Stubber
from fastapi.testclient import TestClient

from app.core import mongodb as mongo_mod
from app.core import redis_client as redis_mod
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.encryption import is_encrypted_blob
from app.main import app
from app.models.audit import AuditLog
from app.models.file import File
from app.models.folder import Folder
from app.models.permission import FilePermission
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.services.storage_service import (
    LocalStorageProvider,
    S3StorageProvider,
    get_s3_storage_provider,
    get_storage_provider,
)


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def run_real_integration_tests():
    client = TestClient(app)

    # 1. [REAL] Health endpoint reports live PostgreSQL + live AWS S3
    health = client.get("/api/v1/health/databases")
    assert_true(health.status_code == 200, f"Health HTTP {health.status_code}")
    hdata = health.json()
    assert_true(
        hdata["databases"]["relational_postgresql"]["status"] == "connected",
        f"Expected PostgreSQL connected, got {hdata['databases']['relational_postgresql']}",
    )
    assert_true(hdata["encryption"]["enabled"] is True, "Encryption must be enabled")
    assert_true(hdata["encryption"]["key_ready"] is True, "256-bit key must be ready")
    assert_true(hdata["storage"]["active_provider"] == "s3", f"Expected STORAGE_TYPE=s3, got {hdata['storage']}")
    assert_true(hdata["storage"]["aws_s3"]["status"] == "connected", f"Expected AWS S3 connected, got {hdata['storage']['aws_s3']}")
    print(
        f"[REAL INTEGRATION] Health PASSED — PostgreSQL=connected, "
        f"AWS_S3=connected (bucket={hdata['storage']['aws_s3']['bucket']}, "
        f"auth_mode={hdata['storage']['aws_s3']['auth_mode']}), "
        f"MongoDB={hdata['databases']['document_mongodb']['status']}, "
        f"Redis={hdata['databases']['cache_redis']['status']}",
        flush=True,
    )

    # 2. [REAL] Verify AWS STS identity & confirm bucket blocks public anonymous HTTP requests
    session = boto3.Session(
        profile_name=settings.AWS_PROFILE or None,
        region_name=settings.AWS_REGION,
    )
    ident = session.client("sts").get_caller_identity()
    assert_true(bool(ident.get("Arn")), "Missing STS ARN")
    anon_res = httpx.get(
        f"https://{settings.AWS_S3_BUCKET_NAME}.s3.{settings.AWS_REGION}.amazonaws.com/",
        timeout=10.0,
    )
    assert_true(anon_res.status_code in (403, 404), f"Unexpected anonymous S3 access status {anon_res.status_code}")
    print(f"[REAL INTEGRATION] AWS STS Identity verified ({ident['Arn']}); anonymous bucket GET blocked ({anon_res.status_code})", flush=True)

    # 3. [REAL] Full API + PostgreSQL + Live AWS S3 Workflow
    uid = uuid.uuid4().hex[:8]
    owner_email = f"s3_real_owner_{uid}@trustshare.io"
    peer_email = f"s3_real_peer_{uid}@trustshare.io"
    pw = "RealS3Verify2026!"

    r_reg1 = client.post("/api/v1/auth/register", json={"full_name": "S3 Owner", "email": owner_email, "password": pw, "role": "user"})
    r_reg2 = client.post("/api/v1/auth/register", json={"full_name": "S3 Peer", "email": peer_email, "password": pw, "role": "user"})
    assert_true(r_reg1.status_code == 201 and r_reg2.status_code == 201, "User registration failed")

    owner_token = client.post("/api/v1/auth/login", json={"email": owner_email, "password": pw}).json()["access_token"]
    peer_token = client.post("/api/v1/auth/login", json={"email": peer_email, "password": pw}).json()["access_token"]
    oh = {"Authorization": f"Bearer {owner_token}"}
    ph = {"Authorization": f"Bearer {peer_token}"}

    s3_file_id = None
    stored_filename = None
    s3_client = session.client("s3", config=BotoConfig(signature_version="s3v4"))

    try:
        r_folder = client.post("/api/v1/folders/", json={"name": f"AWS_Vault_{uid}"}, headers=oh)
        assert_true(r_folder.status_code == 201, f"Folder create failed: {r_folder.text}")
        folder_id = r_folder.json()["id"]

        payload = f"Confidential TrustShare live S3 integration payload [{uid}]\n".encode("utf-8")
        expected_sha = hashlib.sha256(payload).hexdigest()
        r_up = client.post(
            "/api/v1/files/upload",
            headers=oh,
            data={"folder_id": folder_id},
            files={"file": ("live_s3_secret.txt", io.BytesIO(payload), "text/plain")},
        )
        assert_true(r_up.status_code == 201, f"Live S3 upload failed: {r_up.text}")
        fdata = r_up.json()
        s3_file_id = fdata["id"]
        stored_filename = fdata["filename"]
        assert_true(fdata["storage_provider"] == "s3", f"Expected storage_provider=s3, got {fdata['storage_provider']}")
        assert_true(fdata["is_encrypted"] is True and fdata["encryption_algorithm"] == "AES-256-GCM", "Encryption flags mismatch")
        assert_true(fdata["file_hash"] == expected_sha, "SHA-256 hash mismatch")

        # Inspect raw object directly in AWS S3 to verify real encryption at rest
        s3_provider = get_s3_storage_provider()
        s3_key = s3_provider._object_key(stored_filename)
        raw_obj = s3_client.get_object(Bucket=settings.AWS_S3_BUCKET_NAME, Key=s3_key)
        raw_s3_bytes = raw_obj["Body"].read()
        assert_true(raw_obj.get("ServerSideEncryption") == "AES256", f"Expected SSE AES256, got {raw_obj.get('ServerSideEncryption')}")
        assert_true(is_encrypted_blob(raw_s3_bytes), "Raw S3 object lacks TSENC1 encryption header!")
        assert_true(payload not in raw_s3_bytes, "Plaintext bytes leaked in raw S3 object!")
        print(f"[REAL INTEGRATION] Live S3 upload & raw ciphertext verification PASSED (key={s3_key}, SSE=AES256, TSENC1=True)", flush=True)

        # Authenticated download decrypts and matches SHA-256
        r_dl = client.get(f"/api/v1/files/{s3_file_id}/download", headers=oh)
        assert_true(r_dl.status_code == 200 and r_dl.content == payload, "Live S3 decrypted download mismatch")

        # Integrity verify endpoint
        r_ver = client.post(f"/api/v1/files/{s3_file_id}/verify", headers=oh)
        assert_true(r_ver.status_code == 200 and r_ver.json()["integrity_verified"] is True, "Integrity verify failed")

        # Live AWS S3 presigned URL generation + real HTTPS fetch of encrypted object
        r_pre = client.get(f"/api/v1/files/{s3_file_id}/presigned-url?expires_in_seconds=120", headers=oh)
        assert_true(r_pre.status_code == 200, f"Presigned URL failed: {r_pre.text}")
        pre_url = r_pre.json()["presigned_url"]
        assert_true("X-Amz-Signature=" in pre_url and "X-Amz-Expires=120" in pre_url, "Presigned URL format invalid")
        pre_fetch = httpx.get(pre_url, timeout=15.0)
        assert_true(pre_fetch.status_code == 200 and pre_fetch.content == raw_s3_bytes, "Real S3 presigned URL fetch failed")
        print("[REAL INTEGRATION] Live S3 download decryption, SHA-256 verification & HTTPS presigned URL PASSED", flush=True)

        # Unauthorized access blocked (peer has no share yet)
        assert_true(client.get(f"/api/v1/files/{s3_file_id}/download", headers=ph).status_code == 404, "Unauthorized peer download must fail")
        assert_true(client.get(f"/api/v1/files/{s3_file_id}/presigned-url", headers=ph).status_code == 404, "Unauthorized peer presign must fail")

        # Expiring share link -> valid -> forced expiry check (410 Gone) -> revocation check (410 Gone)
        sh_exp = client.post(f"/api/v1/files/{s3_file_id}/share", headers=oh, json={"access_level": "viewer", "expires_in_hours": 1}).json()
        exp_token = sh_exp["share_token"]
        with SessionLocal() as db:
            perm = db.query(FilePermission).filter(FilePermission.share_token == exp_token).first()
            perm.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
            db.add(perm)
            db.commit()
        r_expired = client.get(f"/api/v1/files/shared/{exp_token}")
        assert_true(r_expired.status_code == 410, f"Expected 410 Gone for expired share link, got {r_expired.status_code}")

        sh_rev = client.post(
            f"/api/v1/files/{s3_file_id}/share",
            headers=oh,
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": peer_email},
        ).json()
        r_peer_shared = client.get(f"/api/v1/files/{s3_file_id}/download", headers=ph)
        assert_true(r_peer_shared.status_code == 200 and r_peer_shared.content == payload, "Shared peer S3 download failed")
        r_revoke = client.delete(f"/api/v1/files/shares/{sh_rev['permission_id']}", headers=oh)
        assert_true(r_revoke.status_code == 200, "Revoke share failed")
        assert_true(client.get(f"/api/v1/files/shared/{sh_rev['share_token']}").status_code == 410, "Revoked link must return 410")
        assert_true(client.get(f"/api/v1/files/{s3_file_id}/download", headers=ph).status_code == 404, "Peer access after revoke must fail")

        # Verify audit records created in PostgreSQL
        with SessionLocal() as db:
            owner_row = db.query(User).filter(User.email == owner_email).first()
            actions = {a.action for a in db.query(AuditLog).filter(AuditLog.user_id == owner_row.id).all()}
            for required_action in ("FILE_UPLOADED", "FILE_DOWNLOADED", "INTEGRITY_VERIFY", "S3_PRESIGNED_URL", "FILE_SHARED", "SHARE_REVOKED"):
                assert_true(required_action in actions, f"Missing AuditLog action {required_action}")

        # Permanent delete cleans S3 object & PostgreSQL record
        r_del = client.delete(f"/api/v1/files/{s3_file_id}?permanent=true", headers=oh)
        assert_true(r_del.status_code == 200, f"Permanent S3 delete failed: {r_del.text}")
        s3_file_id = None
        client.delete(f"/api/v1/folders/{folder_id}", headers=oh)

        # Confirm object is gone from S3
        deleted_from_s3 = False
        try:
            s3_client.head_object(Bucket=settings.AWS_S3_BUCKET_NAME, Key=s3_key)
        except ClientError as exc:
            if exc.response["Error"]["Code"] in ("404", "NoSuchKey"):
                deleted_from_s3 = True
        assert_true(deleted_from_s3, "S3 object still exists after permanent delete!")

        # Logout JWT revocation
        assert_true(client.post("/api/v1/auth/logout", headers=oh).status_code == 200, "Logout failed")
        assert_true(client.get("/api/v1/auth/me", headers=oh).status_code == 401, "Revoked JWT still accepted!")
        print("[REAL INTEGRATION] Permissions, expiry (410), revocation (410), audit logs, S3 permanent deletion & logout PASSED", flush=True)

    finally:
        # Guarantee test cleanup in both S3 and PostgreSQL
        if stored_filename:
            try:
                get_s3_storage_provider().delete_file(stored_filename)
            except Exception:
                pass
        with SessionLocal() as db:
            for em in (owner_email, peer_email):
                usr = db.query(User).filter(User.email == em).first()
                if usr:
                    db.query(AuditLog).filter(AuditLog.user_id == usr.id).delete()
                    db.query(RevokedToken).filter(RevokedToken.user_id == usr.id).delete()
                    for fobj in db.query(File).filter(File.owner_id == usr.id).all():
                        db.query(FilePermission).filter(FilePermission.file_id == fobj.id).delete()
                        db.delete(fobj)
                    db.query(Folder).filter(Folder.owner_id == usr.id).delete()
                    db.delete(usr)
            db.commit()


def run_mock_unit_tests():
    # 1. [MOCK UNIT TEST] MongoDB & Redis protocol checks when local daemons are offline
    mongo_live = mongo_mod.check_mongodb_connection().get("status") == "connected"
    redis_live = redis_mod.check_redis_connection().get("status") == "connected"

    if mongo_live:
        doc_id = mongo_mod.insert_mongo_event("security_audit_events", {"action": "QA_VERIFY_LIVE", "user_id": "qa"})
        assert_true(bool(doc_id), "Live Mongo insert failed")
        assert_true(mongo_mod.delete_mongo_audit_events("security_audit_events", {"_id": doc_id}) == 1, "Live Mongo delete failed")
        print("[REAL INTEGRATION] MongoDB LIVE CRUD verified", flush=True)
    else:
        from bson import ObjectId

        class _MockCollection:
            def __init__(self):
                self.docs = []
                self.indexes = []

            def create_index(self, spec):
                self.indexes.append(spec)

            def insert_one(self, doc):
                oid = ObjectId()
                self.docs.append({**doc, "_id": oid})
                return type("Ins", (), {"inserted_id": oid})()

            def find(self, query):
                rows = [d for d in self.docs if all(d.get(k) == v for k, v in query.items())]
                return type("Cur", (list,), {
                    "sort": lambda self_c, k, d: _MockCursor(sorted(self_c, key=lambda x: x.get(k, ""), reverse=(d == -1))),
                })(rows)

            def update_one(self, filt, upd):
                for d in self.docs:
                    if d["_id"] == filt["_id"]:
                        d.update(upd.get("$set", {}))
                        return type("Upd", (), {"matched_count": 1})()
                return type("Upd", (), {"matched_count": 0})()

            def delete_many(self, filt):
                before = len(self.docs)
                self.docs = [d for d in self.docs if not all(d.get(k) == v for k, v in filt.items())]
                return type("Del", (), {"deleted_count": before - len(self.docs)})()

        class _MockCursor(list):
            def limit(self, n):
                return list(self)[:n]

        fake_db = {c: _MockCollection() for c in ("user_activity_logs", "file_activity_logs", "security_audit_events")}
        orig_get_db, orig_idx = mongo_mod.get_mongo_db, mongo_mod._indexes_ready
        try:
            mongo_mod._indexes_ready = False
            mongo_mod.get_mongo_db = lambda respect_cooldown=True: fake_db
            doc_id = mongo_mod.insert_mongo_event("security_audit_events", {"action": "QA_MOCK", "user_id": "qa"})
            assert_true(bool(doc_id) and mongo_mod._indexes_ready, "Mock Mongo insert/index failed")
            assert_true(len(mongo_mod.get_mongo_audit_logs("security_audit_events", action="QA_MOCK")) == 1, "Mock Mongo query failed")
            assert_true(mongo_mod.update_mongo_audit_event("security_audit_events", doc_id, {"ok": True}), "Mock Mongo update failed")
            assert_true(mongo_mod.delete_mongo_audit_events("security_audit_events", {"_id": doc_id}) == 1, "Mock Mongo delete failed")
            print("[MOCK UNIT TEST] MongoDB offline locally (27017 unavailable); helper CRUD/index logic verified via mock", flush=True)
        finally:
            mongo_mod.get_mongo_db, mongo_mod._indexes_ready = orig_get_db, orig_idx

    if redis_live:
        key = f"qa:live:{uuid.uuid4().hex}"
        assert_true(redis_mod.set_json_cache(key, {"ok": True}, expire_seconds=30), "Live Redis set failed")
        assert_true(redis_mod.delete_cache(key), "Live Redis delete failed")
        print("[REAL INTEGRATION] Redis LIVE cache verified", flush=True)
    else:
        class _FakeRedis:
            def __init__(self):
                self.store = {}
                self.ttls = {}

            def set(self, k, v, ex=None):
                self.store[k] = v
                if ex is not None:
                    self.ttls[k] = int(ex)
                return True

            def get(self, k):
                return self.store.get(k)

            def ttl(self, k):
                return self.ttls.get(k, -1)

            def incrby(self, k, amt):
                cur = int(self.store.get(k, 0)) + amt
                self.store[k] = str(cur)
                return cur

            def expire(self, k, s):
                self.ttls[k] = int(s)
                return True

            def delete(self, k):
                self.ttls.pop(k, None)
                return 1 if self.store.pop(k, None) is not None else 0

        fake_r = _FakeRedis()
        orig_get_r = redis_mod.get_redis_client
        try:
            redis_mod.get_redis_client = lambda respect_cooldown=True: fake_r
            assert_true(redis_mod.set_json_cache("qa:k", {"files": 1}, expire_seconds=90), "Mock Redis set failed")
            assert_true(redis_mod.get_json_cache("qa:k") == {"files": 1}, "Mock Redis get failed")
            assert_true(redis_mod.get_cache_ttl("qa:k") == 90, "Mock Redis TTL failed")
            assert_true(redis_mod.increment_counter("qa:dl", 1, expire_seconds=60) == 1, "Mock Redis incr failed")
            assert_true(redis_mod.delete_cache("qa:k"), "Mock Redis delete failed")
            print("[MOCK UNIT TEST] Redis offline locally (6379 unavailable); JSON cache/TTL/counter logic verified via mock", flush=True)
        finally:
            redis_mod.get_redis_client = orig_get_r

    # 2. [MOCK UNIT TEST] Offline Stubber check for deterministic S3StorageProvider error/cleanup unit coverage
    s3_client = boto3.client(
        "s3",
        region_name="ap-south-1",
        aws_access_key_id="STUBUNITACCESSKEY001",
        aws_secret_access_key="stub-unit-secret-key-for-botocore-stubber",
        config=BotoConfig(signature_version="s3v4"),
    )
    stubber = Stubber(s3_client)
    provider = S3StorageProvider(
        bucket_name="unit-stub-bucket",
        region_name="ap-south-1",
        prefix="trustshare-vault",
        aws_access_key_id="STUBUNITACCESSKEY001",
        aws_secret_access_key="stub-unit-secret-key-for-botocore-stubber",
        s3_client=s3_client,
    )
    payload = b"Unit Stubber AES-256-GCM test bytes"
    captured = {}
    stubber.add_response("put_object", {"ETag": '"stub"'}, {
        "Bucket": "unit-stub-bucket",
        "Key": botocore.stub.ANY,
        "Body": botocore.stub.ANY,
        "ContentType": "text/plain",
        "ServerSideEncryption": "AES256",
        "Metadata": botocore.stub.ANY,
    })
    with stubber:
        orig_put = s3_client.put_object
        s3_client.put_object = lambda **kw: (captured.update(kw) or orig_put(**kw))
        try:
            fn, _, _, _ = provider.save_file(type("U", (), {"filename": "u.txt", "file": io.BytesIO(payload), "content_type": "text/plain"})())
        finally:
            s3_client.put_object = orig_put
    stubber.add_response("get_object", {"Body": StreamingBody(io.BytesIO(captured["Body"]), len(captured["Body"]))}, {"Bucket": "unit-stub-bucket", "Key": captured["Key"]})
    with stubber:
        assert_true(provider.read_file_bytes(fn, is_encrypted=True) == payload, "Stubbed S3 decrypt mismatch")
    assert_true(isinstance(LocalStorageProvider(), LocalStorageProvider), "Local fallback provider check")
    print("[MOCK UNIT TEST] Deterministic boto3 Stubber S3 unit check PASSED", flush=True)

    # 3. [MOCK UNIT TEST] Verify production fail-safe refuses ephemeral key fallback without FILE_ENCRYPTION_KEY
    import app.core.encryption as enc_mod
    orig_env = settings.ENVIRONMENT
    orig_key = settings.FILE_ENCRYPTION_KEY
    orig_cache = enc_mod._cached_master_key
    try:
        settings.ENVIRONMENT = "production"
        settings.FILE_ENCRYPTION_KEY = None
        enc_mod._cached_master_key = None
        raised = False
        try:
            enc_mod.get_master_key()
        except RuntimeError as exc:
            raised = "FILE_ENCRYPTION_KEY" in str(exc)
        assert_true(raised, "Expected RuntimeError when ENVIRONMENT=production and FILE_ENCRYPTION_KEY is missing")
        print("[MOCK UNIT TEST] Production fail-safe encryption check PASSED", flush=True)
    finally:
        settings.ENVIRONMENT = orig_env
        settings.FILE_ENCRYPTION_KEY = orig_key
        enc_mod._cached_master_key = orig_cache


def main():
    run_real_integration_tests()
    run_mock_unit_tests()
    print("\nALL REAL INTEGRATION & MOCK UNIT CHECKS PASSED!", flush=True)


if __name__ == "__main__":
    main()
