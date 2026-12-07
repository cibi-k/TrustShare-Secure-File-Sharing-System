import uuid
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import relationship
from app.core.database import Base


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    event_type = Column(String(64), index=True, nullable=False)
    severity = Column(String(20), index=True, nullable=False)  # LOW | MEDIUM | HIGH | CRITICAL
    user_id = Column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    username = Column(String(255), index=True, nullable=True)
    ip_address = Column(String(45), index=True, nullable=True)
    resource = Column(String(255), nullable=True)
    description = Column(String(500), nullable=False)
    detection_reason = Column(String(500), nullable=False)
    dedup_key = Column(String(255), index=True, nullable=False)
    occurrence_count = Column(Integer, default=1, nullable=False)
    status = Column(String(20), default="OPEN", index=True, nullable=False)  # OPEN | ACKNOWLEDGED | RESOLVED
    notification_dispatched = Column(Boolean, default=False, nullable=False)
    detected_at = Column(DateTime(timezone=True), server_default=func.now(), index=True, nullable=False)
    last_seen_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User")
