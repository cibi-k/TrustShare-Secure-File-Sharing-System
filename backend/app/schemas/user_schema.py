from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

class UserBase(BaseModel):
    email: EmailStr
    full_name: str
    role: Optional[str] = "User"

class UserCreate(BaseModel):
    email: EmailStr
    full_name: str
    password: str = Field(..., min_length=6, description="Minimum 6 characters")
    role: Optional[str] = "User"

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    password: Optional[str] = None


class UserProfileUpdate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)

class UserResponse(UserBase):
    id: str
    role: str
    storage_quota_bytes: int
    storage_used_bytes: int
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
