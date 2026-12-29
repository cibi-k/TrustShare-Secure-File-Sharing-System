from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import datetime


class FileResponse(BaseModel):
    id: str
    owner_id: str
    folder_id: Optional[str] = None
    organization_id: Optional[str] = None
    filename: str
    original_name: str
    mime_type: str
    file_size_bytes: int
    file_hash: Optional[str] = None
    is_encrypted: bool = True
    encryption_algorithm: str = "AES-256-GCM"
    storage_provider: str = "local"
    is_starred: bool
    is_trashed: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class FileUpdate(BaseModel):
    original_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    folder_id: Optional[str] = None
    is_starred: Optional[bool] = None
    is_trashed: Optional[bool] = None


class FileShareRequest(BaseModel):
    access_level: str = "viewer"  # "viewer" | "editor"
    expires_in_hours: Optional[int] = Field(default=72, ge=1, le=8760)
    shared_with_email: Optional[EmailStr] = None
    share_scope: Optional[str] = Field(default=None, max_length=20)  # internal | external | link
    team_id: Optional[str] = None


class FilePermissionUpdate(BaseModel):
    access_level: Optional[str] = None
    expires_in_hours: Optional[int] = Field(default=None, ge=1, le=8760)


class FileShareResponse(BaseModel):
    permission_id: Optional[str] = None
    share_token: str
    share_url: str
    access_level: str
    shared_with_email: Optional[str] = None
    expires_at: Optional[datetime] = None
    is_revoked: bool = False
    file: FileResponse


class FilePermissionSummary(BaseModel):
    id: str
    file_id: str
    access_level: str
    share_scope: str = "external"
    invitation_status: str = "accepted"
    share_token: str
    share_url: str
    shared_with_email: Optional[str] = None
    team_id: Optional[str] = None
    expires_at: Optional[datetime] = None
    is_revoked: bool
    created_at: datetime


class SharedWithMeItem(BaseModel):
    permission_id: str
    share_token: str
    access_level: str
    share_scope: str = "external"
    invitation_status: str = "accepted"
    status_label: str = "active"
    is_revoked: bool = False
    is_expired: bool = False
    expires_at: Optional[datetime] = None
    shared_by_name: str
    shared_by_email: str
    organization_name: Optional[str] = None
    file: FileResponse


class SharedByMeItem(BaseModel):
    permission_id: str
    share_token: str
    share_url: str
    access_level: str
    share_scope: str = "external"
    invitation_status: str = "accepted"
    shared_with_email: Optional[str] = None
    expires_at: Optional[datetime] = None
    is_revoked: bool
    is_expired: bool = False
    created_at: datetime
    file: FileResponse


class FileIntegrityResponse(BaseModel):
    file_id: str
    original_name: str
    is_encrypted: bool
    encryption_algorithm: str
    storage_provider: str = "local"
    stored_hash: Optional[str] = None
    computed_hash: str
    integrity_verified: bool
    encryption_verified: bool
    verified_at: datetime


class PresignedUrlResponse(BaseModel):
    file_id: str
    original_name: str
    storage_provider: str
    presigned_url: str
    expires_in_seconds: int
    encrypted_object: bool
    encryption_algorithm: str
