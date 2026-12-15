import uuid
from sqlalchemy import Column, DateTime, ForeignKey, String, func
from app.core.database import Base


class EmailDeliveryLog(Base):
    """Records email delivery outcomes without storing tokens, passwords, or API keys."""

    __tablename__ = "email_delivery_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    recipient_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    recipient_email = Column(String(255), index=True, nullable=False)
    email_type = Column(String(64), index=True, nullable=False)
    subject = Column(String(255), nullable=False)
    provider = Column(String(32), default="resend", nullable=False)
    status = Column(String(32), index=True, nullable=False)  # SENT | FAILED | SKIPPED_NOT_CONFIGURED
    provider_message_id = Column(String(128), nullable=True)
    error_message = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True, nullable=False)
