import uuid
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    recipient_user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    notification_type = Column(String(64), index=True, nullable=False)
    severity = Column(String(20), default="INFO", nullable=False)  # INFO | LOW | MEDIUM | HIGH | CRITICAL
    title = Column(String(160), nullable=False)
    description = Column(String(500), nullable=False)
    resource = Column(String(255), nullable=True)
    is_read = Column(Boolean, default=False, index=True, nullable=False)
    read_at = Column(DateTime(timezone=True), nullable=True)
    is_admin_alert = Column(Boolean, default=False, index=True, nullable=False)
    delivery_channel = Column(String(32), default="in_app", nullable=False)
    delivery_status = Column(String(32), default="DELIVERED", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), index=True, nullable=False)

    recipient = relationship("User")
