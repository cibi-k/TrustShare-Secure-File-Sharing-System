from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field


class OrganizationSummary(BaseModel):
    id: str
    name: str
    slug: str
    business_email: str
    description: Optional[str] = None
    member_role: str = "member"
    storage_quota_bytes: int
    storage_used_bytes: int
    is_active: bool = True

    class Config:
        from_attributes = True


class OrganizationDetailResponse(BaseModel):
    id: str
    name: str
    slug: str
    business_email: str
    description: Optional[str] = None
    owner_user_id: str
    storage_quota_bytes: int
    storage_used_bytes: int
    is_active: bool
    member_role: str
    member_count: int
    pending_invites_count: int
    file_count: int
    folder_count: int
    internal_shares_count: int
    external_shares_count: int
    created_at: datetime
    updated_at: datetime


class OrganizationUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    business_email: Optional[EmailStr] = None
    description: Optional[str] = Field(default=None, max_length=500)


class OrganizationMemberInviteRequest(BaseModel):
    email: EmailStr
    member_role: str = Field(default="member")  # manager | member | viewer


class OrganizationMemberUpdateRequest(BaseModel):
    member_role: str  # manager | member | viewer


class OrganizationMemberResponse(BaseModel):
    id: str
    organization_id: str
    user_id: Optional[str] = None
    invited_email: str
    full_name: Optional[str] = None
    member_role: str
    status: str
    expires_at: Optional[datetime] = None
    joined_at: Optional[datetime] = None
    created_at: datetime


class OrganizationInviteAcceptRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


class OrganizationInvitePreviewResponse(BaseModel):
    organization_id: str
    organization_name: str
    business_email: str
    invited_email: str
    member_role: str
    status: str
    existing_account: bool = False
    expires_at: Optional[datetime] = None


class OrganizationAdminSummary(BaseModel):
    id: str
    name: str
    slug: str
    business_email: str
    owner_user_id: str
    owner_email: Optional[str] = None
    owner_name: Optional[str] = None
    member_count: int
    file_count: int
    active_shares_count: int
    storage_quota_bytes: int
    storage_used_bytes: int
    is_active: bool
    created_at: datetime


class OrganizationAdminUpdateRequest(BaseModel):
    is_active: Optional[bool] = None
    storage_quota_bytes: Optional[int] = Field(default=None, ge=1048576, le=1099511627776)
