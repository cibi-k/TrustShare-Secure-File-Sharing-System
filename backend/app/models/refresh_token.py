import uuid
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, func
from app.core.database import Base


class RefreshToken(Base):
    """Stores hashed single-use refresh tokens with family tracking for rotation and reuse detection."""

    __tablename__ = "refresh_tokens"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    token_hash = Column(String(64), unique=True, index=True, nullable=False)
    family_id = Column(String(64), index=True, nullable=False)
    jti = Column(String(64), unique=True, index=True, nullable=False)
    replaced_by_jti = Column(String(64), nullable=True)
    is_revoked = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
