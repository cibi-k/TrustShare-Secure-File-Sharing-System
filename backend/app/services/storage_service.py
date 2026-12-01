import os
import hashlib
import uuid
from abc import ABC, abstractmethod
from typing import Tuple, Any
from fastapi import HTTPException
from app.core.config import settings
from app.core.encryption import (
    ENCRYPTION_ALGORITHM,
    encrypt_bytes,
    decrypt_bytes,
    is_encrypted_blob,
)


class StorageProvider(ABC):
    """
    Abstract Storage Interface allowing drop-in replacement
    between Local FileSystem, AWS S3, or Azure Blob Storage.
    """

    @abstractmethod
    def save_file(self, upload_file: Any) -> Tuple[str, str, int, str]:
        """
        Saves uploaded file stream (encrypted when ENCRYPTION_ENABLED=True).
        Returns: (stored_filename, storage_path, plaintext_size_bytes, plaintext_sha256_hash)
        """
        pass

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

    def __init__(self, base_directory: str = settings.LOCAL_STORAGE_DIR):
        self.base_dir = os.path.abspath(base_directory)
        os.makedirs(self.base_dir, exist_ok=True)

    def save_file(self, upload_file: Any) -> Tuple[str, str, int, str]:
        original_name = getattr(upload_file, "filename", "unnamed_file") or "unnamed_file"
        file_ext = os.path.splitext(original_name)[1].lower()
        unique_filename = f"{uuid.uuid4().hex}{file_ext}"
        destination_path = os.path.join(self.base_dir, unique_filename)

        sha256_hasher = hashlib.sha256()
        raw_chunks = []
        total_size = 0

        raw_stream = getattr(upload_file, "file", upload_file)

        try:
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

                sha256_hasher.update(chunk)
                raw_chunks.append(chunk)

            plaintext = b"".join(raw_chunks)
            file_hash = sha256_hasher.hexdigest()

            payload = (
                encrypt_bytes(plaintext, associated_data=unique_filename.encode("utf-8"))
                if settings.ENCRYPTION_ENABLED
                else plaintext
            )

            with open(destination_path, "wb") as buffer:
                buffer.write(payload)

            return unique_filename, destination_path, total_size, file_hash

        except HTTPException:
            raise
        except Exception as e:
            if os.path.exists(destination_path):
                os.remove(destination_path)
            raise HTTPException(status_code=500, detail=f"Failed to store file: {str(e)}")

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


_storage_instance: StorageProvider = LocalStorageProvider()


def get_storage_provider() -> StorageProvider:
    return _storage_instance


def active_encryption_algorithm() -> str:
    return ENCRYPTION_ALGORITHM if settings.ENCRYPTION_ENABLED else "NONE"
