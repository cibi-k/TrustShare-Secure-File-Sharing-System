import uuid
from sqlalchemy import Column, DateTime, ForeignKey, String, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class EmailToken(Base):
    """Stores single-use hashed email verification and password reset tokens (never plaintext)."""

    __tablename__ = "email_tokens"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    purpose = Column(String(32), index=True, nullable=False)  # email_verification | password_reset
    token_hash = Column(String(64), unique=True, index=True, nullable=False)
    target_email = Column(String(255), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User")
