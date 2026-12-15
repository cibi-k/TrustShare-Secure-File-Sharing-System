import os
import hashlib
import mimetypes
import uuid
from abc import ABC, abstractmethod
from typing import Tuple, Any, Optional, Dict
from fastapi import HTTPException
from app.core.config import settings
from app.core.encryption import (
    ENCRYPTION_ALGORITHM,
    encrypt_bytes,
    decrypt_bytes,
    is_encrypted_blob,
)


def _extract_upload_payload(
    upload_file: Any,
    max_allowed_bytes: Optional[int] = None,
) -> Tuple[str, str, bytes, int, str]:
    """Reads an upload stream within size/quota limits BEFORE encryption or storage write."""
    original_name = getattr(upload_file, "filename", "unnamed_file") or "unnamed_file"
    file_ext = os.path.splitext(original_name)[1].lower()
    unique_filename = f"{uuid.uuid4().hex}{file_ext}"

    declared_size = getattr(upload_file, "size", None)
    if declared_size is not None:
        if declared_size > settings.MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB.",
            )
        if max_allowed_bytes is not None and declared_size > max_allowed_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"Storage quota exceeded. Available: {max(0, max_allowed_bytes)} bytes.",
            )

    sha256_hasher = hashlib.sha256()
    raw_chunks = []
    total_size = 0
    raw_stream = getattr(upload_file, "file", upload_file)

    while True:
        chunk = raw_stream.read(1024 * 64)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > settings.MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_BYTES // (1024 * 1024)} MB.",
            )
        if max_allowed_bytes is not None and total_size > max_allowed_bytes:
            raise HTTPException(
                status_code=400,
                detail=f"Storage quota exceeded. Available: {max(0, max_allowed_bytes)} bytes.",
            )
        sha256_hasher.update(chunk)
        raw_chunks.append(chunk)

    plaintext = b"".join(raw_chunks)
    file_hash = sha256_hasher.hexdigest()
    payload = (
        encrypt_bytes(plaintext, associated_data=unique_filename.encode("utf-8"))
        if settings.ENCRYPTION_ENABLED
        else plaintext
    )
    return unique_filename, original_name, payload, total_size, file_hash


def _decode_stored_payload(stored_bytes: bytes, stored_filename: str, is_encrypted: bool) -> bytes:
    """Verifies TSENC1 envelope and decrypts stored bytes when encrypted."""
    if is_encrypted_blob(stored_bytes):
        try:
            return decrypt_bytes(
                stored_bytes, associated_data=stored_filename.encode("utf-8")
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=500,
                detail="File decryption or integrity tag verification failed.",
            ) from exc

    if is_encrypted:
        raise HTTPException(
            status_code=500,
            detail="Expected AES-256 encrypted payload, but stored envelope header is missing.",
        )

    return stored_bytes


class StorageProvider(ABC):
    """
    Abstract Storage Interface allowing drop-in replacement
    between Local FileSystem, AWS S3, or Azure Blob Storage.
    """

    provider_name: str = "local"

    def prepare_upload(
        self,
        upload_file: Any,
        max_allowed_bytes: Optional[int] = None,
    ) -> Tuple[str, str, bytes, int, str, str]:
        """Streams upload up to limits, hashes plaintext SHA-256, and encrypts in-memory before storage I/O."""
        unique_filename, original_name, payload, total_size, file_hash = _extract_upload_payload(
            upload_file, max_allowed_bytes=max_allowed_bytes
        )
        content_type = getattr(upload_file, "content_type", None)
        if not content_type or content_type == "application/octet-stream":
            guessed, _ = mimetypes.guess_type(original_name)
            content_type = guessed or "application/octet-stream"
        return unique_filename, original_name, payload, total_size, file_hash, content_type

    @abstractmethod
    def write_prepared_upload(
        self,
        stored_filename: str,
        payload: bytes,
        content_type: str,
        file_hash: str,
    ) -> str:
        """Persists already-prepared encrypted bytes and returns storage_path."""
        pass

    def save_file(
        self,
        upload_file: Any,
        max_allowed_bytes: Optional[int] = None,
    ) -> Tuple[str, str, int, str]:
        """
        Saves uploaded file stream (encrypted when ENCRYPTION_ENABLED=True).
        Enforces max_allowed_bytes before writing when supplied.
        Returns: (stored_filename, storage_path, plaintext_size_bytes, plaintext_sha256_hash)
        """
        unique_filename, _, payload, total_size, file_hash, content_type = self.prepare_upload(
            upload_file, max_allowed_bytes=max_allowed_bytes
        )
        storage_path = self.write_prepared_upload(unique_filename, payload, content_type, file_hash)
        return unique_filename, storage_path, total_size, file_hash

    @abstractmethod
    def get_file_path(self, stored_filename: str) -> str:
        """Returns the local physical path or cloud URI of the stored file."""
        pass

    @abstractmethod
    def read_file_bytes(self, stored_filename: str, is_encrypted: bool = True) -> bytes:
        """Reads stored file bytes and decrypts AES-256-GCM content when encrypted."""
        pass

    @abstractmethod
    def delete_file(self, stored_filename: str) -> bool:
        """Deletes file from storage."""
        pass


class LocalStorageProvider(StorageProvider):
    """
    Local filesystem storage provider with AES-256-GCM encryption at rest
    and streaming plaintext SHA-256 integrity hashing.
    """

    provider_name: str = "local"

    def __init__(self, base_directory: str = settings.LOCAL_STORAGE_DIR):
        self.base_dir = os.path.abspath(base_directory)
        os.makedirs(self.base_dir, exist_ok=True)

    def write_prepared_upload(
        self,
        stored_filename: str,
        payload: bytes,
        content_type: str,
        file_hash: str,
    ) -> str:
        destination_path = os.path.join(self.base_dir, stored_filename)
        try:
            with open(destination_path, "wb") as buffer:
                buffer.write(payload)
            return destination_path
        except HTTPException:
            raise
        except Exception as e:
            if os.path.exists(destination_path):
                os.remove(destination_path)
            raise HTTPException(status_code=500, detail=f"Failed to store file: {str(e)}")

    def save_file(
        self,
        upload_file: Any,
        max_allowed_bytes: Optional[int] = None,
    ) -> Tuple[str, str, int, str]:
        return super().save_file(upload_file, max_allowed_bytes=max_allowed_bytes)

    def get_file_path(self, stored_filename: str) -> str:
        file_path = os.path.abspath(os.path.join(self.base_dir, stored_filename))
        # Security: Prevent directory traversal attacks
        if os.path.commonpath([self.base_dir, file_path]) != self.base_dir:
            raise HTTPException(status_code=400, detail="Invalid file path access")
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="File not found on storage disk")
        return file_path

    def read_file_bytes(self, stored_filename: str, is_encrypted: bool = True) -> bytes:
        file_path = self.get_file_path(stored_filename)
        with open(file_path, "rb") as f:
            stored_bytes = f.read()
        return _decode_stored_payload(stored_bytes, stored_filename, is_encrypted)

    def delete_file(self, stored_filename: str) -> bool:
        try:
            file_path = os.path.abspath(os.path.join(self.base_dir, stored_filename))
            if os.path.commonpath([self.base_dir, file_path]) != self.base_dir:
                return False
            if os.path.exists(file_path):
                os.remove(file_path)
                return True
            return False
        except Exception:
            return False


class S3StorageProvider(StorageProvider):
    """
    AWS S3 private-bucket storage provider powered by boto3.
    Preserves TrustShare client-of-bucket AES-256-GCM encryption + S3 SSE-AES256 defense in depth.
    """

    provider_name: str = "s3"

    def __init__(
        self,
        bucket_name: Optional[str] = None,
        region_name: Optional[str] = None,
        prefix: Optional[str] = None,
        profile_name: Optional[str] = None,
        aws_access_key_id: Optional[str] = None,
        aws_secret_access_key: Optional[str] = None,
        endpoint_url: Optional[str] = None,
        s3_client: Any = None,
    ):
        self.bucket_name = (bucket_name if bucket_name is not None else settings.AWS_S3_BUCKET_NAME).strip()
        self.region_name = (region_name if region_name is not None else settings.AWS_REGION).strip() or "ap-south-1"
        self.prefix = (prefix if prefix is not None else settings.AWS_S3_PREFIX).strip().strip("/")
        self.profile_name = (profile_name if profile_name is not None else settings.AWS_PROFILE).strip()
        self.access_key = (aws_access_key_id if aws_access_key_id is not None else settings.AWS_ACCESS_KEY_ID).strip()
        self.secret_key = (aws_secret_access_key if aws_secret_access_key is not None else settings.AWS_SECRET_ACCESS_KEY).strip()
        self.endpoint_url = endpoint_url if endpoint_url is not None else settings.AWS_S3_ENDPOINT_URL
        self._client = s3_client

    def _get_session(self):
        import boto3

        if self.access_key and self.secret_key:
            return boto3.Session(
                aws_access_key_id=self.access_key,
                aws_secret_access_key=self.secret_key,
                region_name=self.region_name,
            )
        if self.profile_name:
            return boto3.Session(
                profile_name=self.profile_name,
                region_name=self.region_name,
            )
        raise HTTPException(
            status_code=503,
            detail="AWS S3 storage is selected but neither AWS_PROFILE nor AWS credentials are configured.",
        )

    def _get_client(self):
        if self._client is not None:
            return self._client
        if not self.bucket_name:
            raise HTTPException(
                status_code=503,
                detail="AWS S3 storage is selected but AWS_S3_BUCKET_NAME is not configured.",
            )
        from botocore.config import Config as BotoConfig

        session = self._get_session()
        resolved_endpoint = self.endpoint_url or f"https://s3.{self.region_name}.amazonaws.com"
        self._client = session.client(
            "s3",
            endpoint_url=resolved_endpoint,
            config=BotoConfig(
                signature_version="s3v4",
                s3={"addressing_style": "virtual"},
            ),
        )
        return self._client

    def _object_key(self, stored_filename: str) -> str:
        clean_name = stored_filename.replace("\\", "/").lstrip("/")
        if not clean_name or ".." in clean_name.split("/"):
            raise HTTPException(status_code=400, detail="Invalid S3 object key")
        return f"{self.prefix}/{clean_name}" if self.prefix else clean_name

    def write_prepared_upload(
        self,
        stored_filename: str,
        payload: bytes,
        content_type: str,
        file_hash: str,
    ) -> str:
        object_key = self._object_key(stored_filename)
        client = self._get_client()
        try:
            client.put_object(
                Bucket=self.bucket_name,
                Key=object_key,
                Body=payload,
                ContentType=content_type,
                ServerSideEncryption="AES256",
                Metadata={
                    "sha256": file_hash,
                    "tsenc-encrypted": str(settings.ENCRYPTION_ENABLED).lower(),
                    "tsenc-algorithm": active_encryption_algorithm(),
                },
            )
            return f"s3://{self.bucket_name}/{object_key}"
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Failed to upload file to AWS S3: {str(e)}")

    def save_file(
        self,
        upload_file: Any,
        max_allowed_bytes: Optional[int] = None,
    ) -> Tuple[str, str, int, str]:
        return super().save_file(upload_file, max_allowed_bytes=max_allowed_bytes)

    def get_file_path(self, stored_filename: str) -> str:
        object_key = self._object_key(stored_filename)
        client = self._get_client()
        try:
            client.head_object(Bucket=self.bucket_name, Key=object_key)
        except Exception as e:
            raise HTTPException(status_code=404, detail=f"Object not found in AWS S3: {str(e)}")
        return f"s3://{self.bucket_name}/{object_key}"

    def read_file_bytes(self, stored_filename: str, is_encrypted: bool = True) -> bytes:
        object_key = self._object_key(stored_filename)
        client = self._get_client()
        try:
            response = client.get_object(Bucket=self.bucket_name, Key=object_key)
            body = response["Body"].read()
        except Exception as e:
            err_msg = str(e)
            if "NoSuchKey" in err_msg or "404" in err_msg:
                raise HTTPException(status_code=404, detail="File object not found in AWS S3 bucket")
            raise HTTPException(status_code=502, detail=f"Failed to read file from AWS S3: {err_msg}")
        return _decode_stored_payload(body, stored_filename, is_encrypted)

    def delete_file(self, stored_filename: str) -> bool:
        try:
            object_key = self._object_key(stored_filename)
            client = self._get_client()
            client.delete_object(Bucket=self.bucket_name, Key=object_key)
            return True
        except Exception:
            return False

    def generate_presigned_download_url(
        self,
        stored_filename: str,
        expires_in_seconds: Optional[int] = None,
        download_filename: Optional[str] = None,
    ) -> str:
        object_key = self._object_key(stored_filename)
        client = self._get_client()
        ttl = expires_in_seconds or settings.AWS_S3_PRESIGNED_EXPIRY_SECONDS
        params: Dict[str, Any] = {
            "Bucket": self.bucket_name,
            "Key": object_key,
        }
        if download_filename:
            safe_name = os.path.basename(download_filename).replace('"', "")
            params["ResponseContentDisposition"] = f'attachment; filename="{safe_name}"'
        try:
            return client.generate_presigned_url(
                ClientMethod="get_object",
                Params=params,
                ExpiresIn=ttl,
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Failed to generate AWS S3 presigned URL: {str(e)}")


_local_storage_instance = LocalStorageProvider()
_s3_storage_instance: Optional[S3StorageProvider] = None


def get_s3_storage_provider() -> S3StorageProvider:
    global _s3_storage_instance
    if (
        _s3_storage_instance is None
        or _s3_storage_instance.bucket_name != settings.AWS_S3_BUCKET_NAME.strip()
        or _s3_storage_instance.region_name != settings.AWS_REGION.strip()
        or _s3_storage_instance.profile_name != settings.AWS_PROFILE.strip()
        or _s3_storage_instance.prefix != settings.AWS_S3_PREFIX.strip().strip("/")
    ):
        _s3_storage_instance = S3StorageProvider()
    return _s3_storage_instance


def resolve_storage_provider(provider_name: Optional[str] = None) -> StorageProvider:
    target = (provider_name or settings.STORAGE_TYPE or "local").strip().lower()
    if target == "s3":
        return get_s3_storage_provider()
    return _local_storage_instance


def get_storage_provider() -> StorageProvider:
    return resolve_storage_provider(settings.STORAGE_TYPE)


def active_encryption_algorithm() -> str:
    return ENCRYPTION_ALGORITHM if settings.ENCRYPTION_ENABLED else "NONE"


def check_storage_health() -> Dict[str, Any]:
    """Reports active storage engine, local vault readiness, and AWS S3 configuration/connectivity."""
    active_type = (settings.STORAGE_TYPE or "local").strip().lower()
    s3_configured = settings.is_s3_configured
    s3_status = "not_configured"
    s3_error = None

    if s3_configured:
        try:
            provider = get_s3_storage_provider()
            provider._get_client().head_bucket(Bucket=provider.bucket_name)
            s3_status = "connected"
        except Exception as e:
            s3_status = "error"
            s3_error = str(e)

    auth_mode = (
        "env_credentials"
        if (settings.AWS_ACCESS_KEY_ID.strip() and settings.AWS_SECRET_ACCESS_KEY.strip())
        else ("aws_profile" if settings.AWS_PROFILE.strip() else "unconfigured")
    )

    return {
        "active_provider": active_type,
        "local": {
            "status": "ready",
            "directory": _local_storage_instance.base_dir,
        },
        "aws_s3": {
            "configured": s3_configured,
            "status": s3_status,
            "auth_mode": auth_mode,
            "profile": settings.AWS_PROFILE.strip() or None,
            "bucket": settings.AWS_S3_BUCKET_NAME or None,
            "region": settings.AWS_REGION,
            "prefix": settings.AWS_S3_PREFIX,
            "presigned_expiry_seconds": settings.AWS_S3_PRESIGNED_EXPIRY_SECONDS,
            "error": s3_error,
        },
    }
