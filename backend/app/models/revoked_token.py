from sqlalchemy import Column, String, DateTime, func
from app.core.database import Base


class RevokedToken(Base):
    """Stores revoked JWT token IDs (jti) for explicit logout enforcement."""

    __tablename__ = "revoked_tokens"

    jti = Column(String(64), primary_key=True)
    user_id = Column(String(36), index=True, nullable=True)
    revoked_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
