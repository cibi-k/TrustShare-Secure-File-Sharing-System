"""
Phase 1 (PostgreSQL, MongoDB, Redis) & Phase 2 (AWS S3 boto3) Verification Suite.

Runs genuine checks against:
1. Live PostgreSQL 17 (`trustshare_db`) via FastAPI TestClient & SQLAlchemy
2. Live or simulated MongoDB CRUD + Redis caching/counter operations (explicitly distinguishing live vs offline daemons)
3. AWS S3 S3StorageProvider (AES-256-GCM + SSE-AES256 upload, decryption download, presigned SigV4 URL, delete, mixed local+S3 routing) using botocore.stub.Stubber / boto3 client
"""

import io
import hashlib
import os
import sys
import uuid
import botocore.session
from botocore.stub import Stubber
from fastapi.testclient import TestClient

from app.main import app
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.encryption import is_encrypted_blob
from app.core import mongodb as mongo_mod
from app.core import redis_client as redis_mod
from app.models.audit import AuditLog
from app.models.file import File
from app.models.revoked_token import RevokedToken
from app.models.user import User
from app.services.storage_service import (
    S3StorageProvider,
    check_storage_health,
    get_storage_provider,
)


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def test_postgres_live_api_crud():
    client = TestClient(app)

    # 1. Health check shows PostgreSQL connected and storage reported
    health = client.get("/api/v1/health/databases")
    assert_true(health.status_code == 200, f"Health HTTP {health.status_code}")
    hdata = health.json()
    assert_true(
        hdata["databases"]["relational_postgresql"]["status"] == "connected",
        f"Expected PostgreSQL connected, got {hdata['databases']['relational_postgresql']}",
    )
    assert_true("storage" in hdata and hdata["storage"]["local"]["status"] == "ready", "Missing storage health")
    print(
        f"[OK] PostgreSQL connected ({hdata['databases']['relational_postgresql']['dialect']}); "
        f"MongoDB={hdata['databases']['document_mongodb']['status']}; "
        f"Redis={hdata['databases']['cache_redis']['status']}; "
        f"AWS_S3={hdata['storage']['aws_s3']['status']}",
        flush=True,
    )

    # 2. Register, Login, Folder, Encrypted Upload, Download, Share, Audit, Logout
    uid = uuid.uuid4().hex[:8]
    email = f"pg_verify_{uid}@trustshare.io"
    pw = "PostgresVerify2026!"

    r_reg = client.post("/api/v1/auth/register", json={
        "full_name": "PostgreSQL Verifier",
        "email": email,
        "password": pw,
        "role": "user",
    })
    assert_true(r_reg.status_code == 201, f"Register failed: {r_reg.text}")

    r_login = client.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert_true(r_login.status_code == 200, f"Login failed: {r_login.text}")
    token = r_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    folder_id = None
    file_id = None
    try:
        r_folder = client.post("/api/v1/folders/", json={"name": f"PG_Folder_{uid}"}, headers=headers)
        assert_true(r_folder.status_code == 201, f"Folder create failed: {r_folder.text}")
        folder_id = r_folder.json()["id"]

        payload = b"TrustShare PostgreSQL + S3 verification payload bytes\n"
        expected_sha = hashlib.sha256(payload).hexdigest()
        r_up = client.post(
            "/api/v1/files/upload",
            headers=headers,
            data={"folder_id": folder_id},
            files={"file": ("pg_verify.txt", io.BytesIO(payload), "text/plain")},
        )
        assert_true(r_up.status_code == 201, f"Upload failed: {r_up.text}")
        fdata = r_up.json()
        file_id = fdata["id"]
        assert_true(fdata["file_hash"] == expected_sha, "SHA-256 mismatch")
        assert_true(fdata["is_encrypted"] is True, "Expected AES-256-GCM enabled")
        assert_true(fdata["storage_provider"] == "local", "Expected local provider")

        # Verify download returns exact decrypted bytes
        r_dl = client.get(f"/api/v1/files/{file_id}/download", headers=headers)
        assert_true(r_dl.status_code == 200 and r_dl.content == payload, "Download decrypted mismatch")

        # Verify integrity endpoint
        r_ver = client.post(f"/api/v1/files/{file_id}/verify", headers=headers)
        assert_true(r_ver.status_code == 200 and r_ver.json()["integrity_verified"] is True, "Integrity verify failed")

        # Share & revoke
        r_share = client.post(
            f"/api/v1/files/{file_id}/share",
            headers=headers,
            json={"access_level": "viewer", "expires_in_hours": 24},
        )
        assert_true(r_share.status_code == 200, f"Share failed: {r_share.text}")
        perm_id = r_share.json()["permission_id"]
        share_token = r_share.json()["share_token"]
        r_pub = client.get(f"/api/v1/files/shared/{share_token}")
        assert_true(r_pub.status_code == 200, "Shared metadata failed")
        r_rev = client.delete(f"/api/v1/files/shares/{perm_id}", headers=headers)
        assert_true(r_rev.status_code == 200, f"Revoke share failed: {r_rev.text}")

        # Local file presigned URL should cleanly return HTTP 400
        r_pre_local = client.get(f"/api/v1/files/{file_id}/presigned-url", headers=headers)
        assert_true(r_pre_local.status_code == 400, f"Expected 400 for local file presign, got {r_pre_local.status_code}")

        # Permanent delete cleans vault & PostgreSQL row
        r_del = client.delete(f"/api/v1/files/{file_id}?permanent=true", headers=headers)
        assert_true(r_del.status_code == 200, f"Permanent delete failed: {r_del.text}")
        file_id = None

        r_fdel = client.delete(f"/api/v1/folders/{folder_id}", headers=headers)
        assert_true(r_fdel.status_code == 200, f"Folder delete failed: {r_fdel.text}")
        folder_id = None

        # Logout writes JWT jti revocation into PostgreSQL
        r_out = client.post("/api/v1/auth/logout", headers=headers)
        assert_true(r_out.status_code == 200, "Logout failed")
        r_me_after = client.get("/api/v1/auth/me", headers=headers)
        assert_true(r_me_after.status_code == 401, "Expected 401 after JWT revocation")

        print("[OK] PostgreSQL full HTTP API CRUD (register, login, folder, encrypted upload/download, verify, share/revoke, delete, logout) PASSED", flush=True)
    finally:
        # Clean test user & test audit records from trustshare_db
        from app.models.folder import Folder
        from app.models.permission import FilePermission

        with SessionLocal() as db:
            usr = db.query(User).filter(User.email == email).first()
            if usr:
                db.query(AuditLog).filter(AuditLog.user_id == usr.id).delete()
                db.query(RevokedToken).filter(RevokedToken.user_id == usr.id).delete()
                user_files = db.query(File).filter(File.owner_id == usr.id).all()
                for fobj in user_files:
                    db.query(FilePermission).filter(FilePermission.file_id == fobj.id).delete()
                    get_storage_provider().delete_file(fobj.filename)
                    db.delete(fobj)
                db.query(Folder).filter(Folder.owner_id == usr.id).delete()
                db.delete(usr)
                db.commit()


def test_mongodb_and_redis_operations():
    # Live check first
    mongo_live = mongo_mod.check_mongodb_connection().get("status") == "connected"
    redis_live = redis_mod.check_redis_connection().get("status") == "connected"

    if mongo_live:
        doc_id = mongo_mod.insert_mongo_event("security_audit_events", {
            "action": "QA_VERIFY_LIVE",
            "user_id": "qa-user",
        })
        assert_true(doc_id is not None, "Live Mongo insert returned None")
        docs = mongo_mod.get_mongo_audit_logs("security_audit_events", action="QA_VERIFY_LIVE")
        assert_true(any(d["_id"] == doc_id for d in docs), "Live Mongo query missed inserted doc")
        assert_true(mongo_mod.update_mongo_audit_event("security_audit_events", doc_id, {"verified": True}), "Live Mongo update failed")
        deleted = mongo_mod.delete_mongo_audit_events("security_audit_events", {"_id": doc_id})
        assert_true(deleted == 1, f"Live Mongo delete count={deleted}")
        print("[OK] MongoDB LIVE daemon CRUD verified", flush=True)
    else:
        # Protocol / helper verification with an in-memory mock collection (does NOT fake live daemon)
        from bson import ObjectId

        class _MockInsertRes:
            def __init__(self, _id):
                self.inserted_id = _id

        class _MockCursor(list):
            def sort(self, key, direction):
                return _MockCursor(sorted(self, key=lambda d: d.get(key, ""), reverse=(direction == -1)))

            def limit(self, n):
                return list(self)[:n]

        class _MockUpdateRes:
            def __init__(self, count):
                self.matched_count = count

        class _MockDeleteRes:
            def __init__(self, count):
                self.deleted_count = count

        class _MockCollection:
            def __init__(self):
                self.docs = []
                self.indexes = []

            def create_index(self, spec):
                self.indexes.append(spec)

            def insert_one(self, doc):
                oid = ObjectId()
                stored = {**doc, "_id": oid}
                self.docs.append(stored)
                return _MockInsertRes(oid)

            def find(self, query):
                matched = [
                    d for d in self.docs
                    if all(d.get(k) == v for k, v in query.items())
                ]
                return _MockCursor(matched)

            def update_one(self, filt, upd):
                for d in self.docs:
                    if d["_id"] == filt["_id"]:
                        d.update(upd.get("$set", {}))
                        return _MockUpdateRes(1)
                return _MockUpdateRes(0)

            def delete_many(self, filt):
                before = len(self.docs)
                self.docs = [
                    d for d in self.docs
                    if not all(d.get(k) == v for k, v in filt.items())
                ]
                return _MockDeleteRes(before - len(self.docs))

        fake_db = {
            "user_activity_logs": _MockCollection(),
            "file_activity_logs": _MockCollection(),
            "security_audit_events": _MockCollection(),
        }
        orig_get_db = mongo_mod.get_mongo_db
        orig_idx = mongo_mod._indexes_ready
        try:
            mongo_mod._indexes_ready = False
            mongo_mod.get_mongo_db = lambda respect_cooldown=True: fake_db
            doc_id = mongo_mod.insert_mongo_event("security_audit_events", {
                "action": "QA_VERIFY_MOCK",
                "user_id": "qa-user",
            })
            assert_true(bool(doc_id), "Mock Mongo insert failed")
            assert_true(mongo_mod._indexes_ready is True, "Mongo index creation helper failed")
            docs = mongo_mod.get_mongo_audit_logs("security_audit_events", action="QA_VERIFY_MOCK")
            assert_true(len(docs) == 1 and docs[0]["_id"] == doc_id, "Mock Mongo query failed")
            assert_true(mongo_mod.update_mongo_audit_event("security_audit_events", doc_id, {"verified": True}), "Mock Mongo update failed")
            deleted = mongo_mod.delete_mongo_audit_events("security_audit_events", {"_id": doc_id})
            assert_true(deleted == 1, "Mock Mongo delete failed")
            print("[OK] MongoDB offline locally (27017 not running); CRUD/index helpers verified via mock collection", flush=True)
        finally:
            mongo_mod.get_mongo_db = orig_get_db
            mongo_mod._indexes_ready = orig_idx

    if redis_live:
        key = f"qa:verify:{uuid.uuid4().hex}"
        assert_true(redis_mod.set_json_cache(key, {"ok": True}, expire_seconds=30), "Live Redis set failed")
        assert_true(redis_mod.get_json_cache(key) == {"ok": True}, "Live Redis get failed")
        assert_true((redis_mod.get_cache_ttl(key) or 0) > 0, "Live Redis TTL missing")
        assert_true(redis_mod.delete_cache(key), "Live Redis delete failed")
        print("[OK] Redis LIVE daemon JSON cache & TTL verified", flush=True)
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
            assert_true(redis_mod.set_json_cache("qa:k", {"files": 3}, expire_seconds=120), "Fake Redis set failed")
            assert_true(redis_mod.get_json_cache("qa:k") == {"files": 3}, "Fake Redis get failed")
            assert_true(redis_mod.get_cache_ttl("qa:k") == 120, "Fake Redis TTL failed")
            assert_true(redis_mod.increment_counter("qa:dl", 1, expire_seconds=60) == 1, "Fake Redis incr failed")
            assert_true(redis_mod.get_counter("qa:dl") == 1, "Fake Redis counter failed")
            assert_true(redis_mod.delete_cache("qa:k"), "Fake Redis delete failed")
            print("[OK] Redis offline locally (6379 not running); JSON cache, TTL & counter helpers verified via mock client", flush=True)
        finally:
            redis_mod.get_redis_client = orig_get_r


def test_s3_provider_encryption_and_presigned_urls():
    import boto3
    from botocore.config import Config as BotoConfig
    from botocore.response import StreamingBody

    # Build a real boto3 S3 client with dummy keys (never calls network thanks to Stubber)
    s3_client = boto3.client(
        "s3",
        region_name="ap-south-1",
        aws_access_key_id="AKIAIOSFODNN7EXAMPLE",
        aws_secret_access_key="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        config=BotoConfig(signature_version="s3v4"),
    )
    stubber = Stubber(s3_client)

    provider = S3StorageProvider(
        bucket_name="trustshare-private-vault-test",
        region_name="ap-south-1",
        prefix="trustshare-vault",
        aws_access_key_id="AKIAIOSFODNN7EXAMPLE",
        aws_secret_access_key="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        s3_client=s3_client,
    )

    plaintext = b"Top secret AWS S3 + AES-256-GCM TrustShare test payload!"
    expected_hash = hashlib.sha256(plaintext).hexdigest()

    class _DummyUpload:
        def __init__(self, filename, raw_bytes, content_type):
            self.filename = filename
            self.file = io.BytesIO(raw_bytes)
            self.content_type = content_type

    captured = {}

    # 1. Stub put_object and run upload
    # Because filename UUID is generated at runtime, intercept via stubber ANY or capture after
    stubber.add_response(
        "put_object",
        {"ETag": '"mock-etag-123"', "ServerSideEncryption": "AES256"},
        {
            "Bucket": "trustshare-private-vault-test",
            "Key": botocore.stub.ANY,
            "Body": botocore.stub.ANY,
            "ContentType": "text/plain",
            "ServerSideEncryption": "AES256",
            "Metadata": {
                "sha256": expected_hash,
                "tsenc-encrypted": "true",
                "tsenc-algorithm": "AES-256-GCM",
            },
        },
    )

    with stubber:
        # Wrap put_object cleanly to capture ciphertext body written to S3
        orig_put = s3_client.put_object

        def _capture_put(**kwargs):
            captured["key"] = kwargs["Key"]
            captured["body"] = kwargs["Body"]
            return orig_put(**kwargs)

        s3_client.put_object = _capture_put
        try:
            stored_filename, storage_path, size_bytes, file_hash = provider.save_file(
                _DummyUpload("s3_secret.txt", plaintext, "text/plain")
            )
        finally:
            s3_client.put_object = orig_put

    assert_true(size_bytes == len(plaintext), "Uploaded size mismatch")
    assert_true(file_hash == expected_hash, "Uploaded hash mismatch")
    assert_true(storage_path.startswith("s3://trustshare-private-vault-test/trustshare-vault/"), f"Unexpected S3 URI: {storage_path}")
    assert_true(is_encrypted_blob(captured["body"]), "Object written to S3 MUST be TSENC1 encrypted!")
    assert_true(plaintext not in captured["body"], "Plaintext leaked in S3 object body!")

    # 2. Stub get_object returning the ciphertext uploaded in step 1 and verify decryption
    stubber.add_response(
        "get_object",
        {
            "Body": StreamingBody(io.BytesIO(captured["body"]), len(captured["body"])),
            "ContentLength": len(captured["body"]),
        },
        {
            "Bucket": "trustshare-private-vault-test",
            "Key": captured["key"],
        },
    )
    with stubber:
        decrypted = provider.read_file_bytes(stored_filename, is_encrypted=True)
    assert_true(decrypted == plaintext, "S3 decrypted bytes did not match original plaintext!")

    # 3. Verify real local SigV4 presigned URL generation (does not require network)
    presigned_url = provider.generate_presigned_download_url(
        stored_filename,
        expires_in_seconds=300,
        download_filename="s3_secret.txt",
    )
    assert_true(
        "trustshare-private-vault-test" in presigned_url
        and "X-Amz-Algorithm=AWS4-HMAC-SHA256" in presigned_url
        and "X-Amz-Expires=300" in presigned_url
        and "X-Amz-Signature=" in presigned_url,
        f"Invalid presigned URL: {presigned_url}",
    )

    # 4. Verify delete_file calls S3 delete_object cleanly
    stubber.add_response(
        "delete_object",
        {},
        {"Bucket": "trustshare-private-vault-test", "Key": captured["key"]},
    )
    with stubber:
        assert_true(provider.delete_file(stored_filename) is True, "S3 delete_file returned False")

    # 5. Verify FastAPI /files/{id}/presigned-url endpoint returns PresignedUrlResponse for S3 files
    client = TestClient(app)
    uid = uuid.uuid4().hex[:8]
    email = f"s3_api_{uid}@trustshare.io"
    pw = "S3VerifyPass2026!"
    client.post("/api/v1/auth/register", json={"full_name": "S3 Tester", "email": email, "password": pw, "role": "user"})
    token = client.post("/api/v1/auth/login", json={"email": email, "password": pw}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Override dependency with stubbed S3StorageProvider for API test
    stubber.add_response(
        "put_object",
        {"ETag": '"api-etag"'},
        {
            "Bucket": "trustshare-private-vault-test",
            "Key": botocore.stub.ANY,
            "Body": botocore.stub.ANY,
            "ContentType": "text/plain",
            "ServerSideEncryption": "AES256",
            "Metadata": botocore.stub.ANY,
        },
    )
    stubber.add_response(
        "delete_object",
        {},
        {"Bucket": "trustshare-private-vault-test", "Key": botocore.stub.ANY},
    )
    app.dependency_overrides[get_storage_provider] = lambda: provider
    try:
        with stubber:
            r_up = client.post(
                "/api/v1/files/upload",
                headers=headers,
                files={"file": ("cloud_doc.txt", io.BytesIO(plaintext), "text/plain")},
            )
            assert_true(r_up.status_code == 201, f"API S3 upload failed: {r_up.text}")
            s3_file_id = r_up.json()["id"]
            assert_true(r_up.json()["storage_provider"] == "s3", "Expected file.storage_provider == 's3'")

            r_pre = client.get(f"/api/v1/files/{s3_file_id}/presigned-url?expires_in_seconds=180", headers=headers)
            assert_true(r_pre.status_code == 200, f"Presigned URL API failed: {r_pre.text}")
            pdata = r_pre.json()
            assert_true("X-Amz-Expires=180" in pdata["presigned_url"], "Presigned expiry mismatch")
            assert_true(pdata["encrypted_object"] is True, "Expected encrypted_object=True")

            r_del = client.delete(f"/api/v1/files/{s3_file_id}?permanent=true", headers=headers)
            assert_true(r_del.status_code == 200, "API S3 delete failed")
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as db:
            usr = db.query(User).filter(User.email == email).first()
            if usr:
                db.query(AuditLog).filter(AuditLog.user_id == usr.id).delete()
                db.delete(usr)
                db.commit()

    print("[OK] AWS S3 S3StorageProvider (TSENC1+SSE-AES256 upload, decryption, SigV4 presigned URL, delete, API routing) PASSED", flush=True)


def main():
    test_postgres_live_api_crud()
    test_mongodb_and_redis_operations()
    test_s3_provider_encryption_and_presigned_urls()
    print("\nALL PHASE 1 & PHASE 2 AUTOMATED CHECKS PASSED!", flush=True)


if __name__ == "__main__":
    main()
