import uuid
from datetime import datetime
from sqlalchemy import Column, String, Boolean, BigInteger, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=True)
    role = Column(String(50), default="User", nullable=False)  # Admin | Organization | User | Guest | External
    account_type = Column(String(32), default="individual", server_default="individual", nullable=False, index=True)  # individual | organization | external | admin
    google_sub = Column(String(255), unique=True, index=True, nullable=True)
    auth_provider = Column(String(20), default="local", server_default="local", nullable=False)  # local | google | both

    @property
    def google_linked(self) -> bool:
        return bool(self.google_sub)

    @property
    def has_password(self) -> bool:
        return bool(self.hashed_password)
    
    storage_quota_bytes = Column(BigInteger, default=1024 * 1024 * 1024, nullable=False)  # 1 GB default
    storage_used_bytes = Column(BigInteger, default=0, nullable=False)
    email_verified = Column(Boolean, default=False, server_default="false", nullable=False)
    email_verified_at = Column(DateTime(timezone=True), nullable=True)
    email_notifications_enabled = Column(Boolean, default=True, server_default="true", nullable=False)
    
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    files = relationship("File", back_populates="owner", cascade="all, delete-orphan")
    folders = relationship("Folder", back_populates="owner", cascade="all, delete-orphan")
    audit_logs = relationship("AuditLog", back_populates="user")
    owned_organizations = relationship("Organization", foreign_keys="Organization.owner_user_id", back_populates="owner")
    organization_memberships = relationship("OrganizationMember", foreign_keys="OrganizationMember.user_id", back_populates="user", cascade="all, delete-orphan")
