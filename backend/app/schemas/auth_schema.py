from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from app.schemas.user_schema import UserResponse


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    login_portal: Optional[str] = Field(default=None, max_length=32)  # individual | organization | external | admin


class RefreshTokenRequest(BaseModel):
    refresh_token: Optional[str] = Field(default=None, min_length=16, max_length=512)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = Field(default=None, max_length=512)
    revoke_all_sessions: bool = False


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: Optional[int] = None
    user: UserResponse


class GoogleAuthRequest(BaseModel):
    credential: str = Field(..., min_length=20, max_length=8192)
    state: Optional[str] = Field(default=None, max_length=256)
    challenge_token: Optional[str] = Field(default=None, max_length=2048)
    login_portal: Optional[str] = Field(default=None, max_length=32)
    require_onboarding: bool = False


class GoogleOnboardingRequiredResponse(BaseModel):
    onboarding_required: bool = True
    onboarding_token: str
    email: EmailStr
    name: str


class GoogleOnboardingCompleteRequest(BaseModel):
    onboarding_token: str = Field(..., min_length=20, max_length=4096)
    account_type: str = Field(..., min_length=4, max_length=32)
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    organization_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    business_email: Optional[EmailStr] = None
    organization_description: Optional[str] = Field(default=None, max_length=500)


class GoogleChallengeResponse(BaseModel):
    client_id: str
    configured: bool
    state: str
    nonce: str
    challenge_token: str
    expires_in: int = 300


class TokenPayload(BaseModel):
    sub: Optional[str] = None
    exp: Optional[int] = None


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=512)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=512)
    new_password: str = Field(..., min_length=8, max_length=128)


class EmailPreferencesUpdate(BaseModel):
    email_notifications_enabled: bool
