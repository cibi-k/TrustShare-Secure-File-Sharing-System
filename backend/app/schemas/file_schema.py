from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

class FileResponse(BaseModel):
    id: str
    owner_id: str
    folder_id: Optional[str] = None
    filename: str
    original_name: str
    mime_type: str
    file_size_bytes: int
    file_hash: Optional[str] = None
    is_starred: bool
    is_trashed: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class FileUpdate(BaseModel):
    original_name: Optional[str] = None
    folder_id: Optional[str] = None
    is_starred: Optional[bool] = None
    is_trashed: Optional[bool] = None

class FileShareRequest(BaseModel):
    access_level: str = "viewer"  # "viewer" | "editor"
    expires_in_hours: Optional[int] = 72  # Default 3 days

class FileShareResponse(BaseModel):
    share_token: str
    share_url: str
    access_level: str
    expires_at: Optional[datetime] = None
    file: FileResponse
