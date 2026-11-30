import os
import hashlib
import uuid
import shutil
from abc import ABC, abstractmethod
from typing import Tuple, Any
from fastapi import UploadFile, HTTPException
from app.core.config import settings

class StorageProvider(ABC):
    """
    Abstract Storage Interface allowing drop-in replacement
    between Local FileSystem, AWS S3, or Azure Blob Storage.
    """

    @abstractmethod
    def save_file(self, upload_file: Any) -> Tuple[str, str, int, str]:
        """
        Saves uploaded file stream.
        Returns: (stored_filename, storage_path, file_size_bytes, sha256_hash)
        """
        pass

    @abstractmethod
    def get_file_path(self, stored_filename: str) -> str:
        """Returns the local physical path or cloud URI of the stored file."""
        pass

    @abstractmethod
    def delete_file(self, stored_filename: str) -> bool:
        """Deletes file from storage."""
        pass


class LocalStorageProvider(StorageProvider):
    """
    Local filesystem storage provider for Milestone 1 development & offline setups.
    Guarantees secure path resolution and streaming SHA-256 hashing.
    """

    def __init__(self, base_directory: str = settings.LOCAL_STORAGE_DIR):
        self.base_dir = os.path.abspath(base_directory)
        os.makedirs(self.base_dir, exist_ok=True)

    def save_file(self, upload_file: Any) -> Tuple[str, str, int, str]:
        # Generate UUID-based collision-free filename
        original_name = getattr(upload_file, "filename", "unnamed_file") or "unnamed_file"
        file_ext = os.path.splitext(original_name)[1].lower()
        unique_filename = f"{uuid.uuid4().hex}{file_ext}"
        destination_path = os.path.join(self.base_dir, unique_filename)

        sha256_hasher = hashlib.sha256()
        total_size = 0

        # Extract file-like stream
        raw_stream = getattr(upload_file, "file", upload_file)

        try:
            with open(destination_path, "wb") as buffer:
                while True:
                    chunk = raw_stream.read(1024 * 64)
                    if not chunk:
                        break
                    total_size += len(chunk)
                    
                    if total_size > settings.MAX_FILE_SIZE_BYTES:
                        buffer.close()
                        if os.path.exists(destination_path):
                            os.remove(destination_path)
                        raise HTTPException(
                            status_code=413,
                            detail=f"File exceeds maximum allowed size of {settings.MAX_FILE_SIZE_BYTES // (1024*1024)} MB."
                        )

                    sha256_hasher.update(chunk)
                    buffer.write(chunk)

            file_hash = sha256_hasher.hexdigest()
            return unique_filename, destination_path, total_size, file_hash

        except HTTPException:
            raise
        except Exception as e:
            if os.path.exists(destination_path):
                os.remove(destination_path)
            raise HTTPException(status_code=500, detail=f"Failed to store file: {str(e)}")

    def get_file_path(self, stored_filename: str) -> str:
        file_path = os.path.join(self.base_dir, stored_filename)
        # Security: Prevent directory traversal attacks
        if not os.path.abspath(file_path).startswith(self.base_dir):
            raise HTTPException(status_code=400, detail="Invalid file path access")
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="File not found on storage disk")
        return file_path

    def delete_file(self, stored_filename: str) -> bool:
        try:
            file_path = os.path.join(self.base_dir, stored_filename)
            if os.path.exists(file_path):
                os.remove(file_path)
                return True
            return False
        except Exception:
            return False


_storage_instance: StorageProvider = LocalStorageProvider()

def get_storage_provider() -> StorageProvider:
    return _storage_instance
