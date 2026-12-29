import uuid
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class FilePermission(Base):
    __tablename__ = "file_permissions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    file_id = Column(String(36), ForeignKey("files.id", ondelete="CASCADE"), nullable=False)
    shared_with_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    shared_with_email = Column(String(255), index=True, nullable=True)
    created_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="SET NULL"), index=True, nullable=True)
    team_id = Column(String(36), ForeignKey("teams.id", ondelete="CASCADE"), index=True, nullable=True)
    
    access_level = Column(String(20), default="viewer", nullable=False)  # "viewer" | "editor"
    share_scope = Column(String(20), default="external", server_default="external", nullable=False)  # "internal" | "external" | "link"
    invitation_status = Column(String(20), default="pending", server_default="pending", nullable=False)  # "pending" | "accepted" | "revoked"
    share_token = Column(String(64), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    is_revoked = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    file = relationship("File", back_populates="permissions")
    shared_with_user = relationship("User", foreign_keys=[shared_with_user_id])
    created_by_user = relationship("User", foreign_keys=[created_by_user_id])
