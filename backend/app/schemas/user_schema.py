from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime
from app.schemas.organization_schema import OrganizationSummary

class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: Optional[str] = "User"

class UserCreate(BaseModel):
    email: EmailStr
    full_name: str
    password: str = Field(..., min_length=6, description="Minimum 6 characters")
    role: Optional[str] = "User"
    account_type: Optional[str] = None  # individual | organization | external
    organization_name: Optional[str] = Field(default=None, max_length=150)
    business_email: Optional[EmailStr] = None
    organization_description: Optional[str] = Field(default=None, max_length=500)


class ExternalInviteRegisterRequest(BaseModel):
    share_token: str = Field(..., min_length=16, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    password: Optional[str] = None


class UserProfileUpdate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class AdminUserUpdate(BaseModel):
    role: Optional[str] = None
    storage_quota_bytes: Optional[int] = Field(default=None, ge=1048576, le=107374182400)
    is_active: Optional[bool] = None

class UserResponse(UserBase):
    id: str
    role: str
    account_type: str = "individual"
    auth_provider: str = "local"
    google_linked: bool = False
    has_password: bool = True
    email_verified: bool = False
    email_verified_at: Optional[datetime] = None
    email_notifications_enabled: bool = True
    storage_quota_bytes: int
    storage_used_bytes: int
    is_active: bool
    organization: Optional[OrganizationSummary] = None
    pending_org_invites_count: int = 0
    pending_file_invites_count: int = 0
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
