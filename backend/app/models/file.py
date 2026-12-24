import uuid
from sqlalchemy import Column, String, Boolean, BigInteger, DateTime, ForeignKey, func
from sqlalchemy.orm import relationship
from app.core.database import Base

class File(Base):
    __tablename__ = "files"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    folder_id = Column(String(36), ForeignKey("folders.id", ondelete="SET NULL"), nullable=True)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="SET NULL"), index=True, nullable=True)
    
    filename = Column(String(255), nullable=False)          # Unique physical filename on disk
    original_name = Column(String(255), nullable=False)     # Original uploaded file name
    storage_path = Column(String(500), nullable=False)      # Path or URI in storage provider
    mime_type = Column(String(100), default="application/octet-stream", nullable=False)
    file_size_bytes = Column(BigInteger, default=0, nullable=False)
    file_hash = Column(String(64), nullable=True)           # SHA-256 integrity hash
    is_encrypted = Column(Boolean, default=True, nullable=False)
    encryption_algorithm = Column(String(32), default="AES-256-GCM", nullable=False)
    storage_provider = Column(String(32), default="local", nullable=False)
    
    is_starred = Column(Boolean, default=False, nullable=False)
    is_trashed = Column(Boolean, default=False, nullable=False)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    # Relationships
    owner = relationship("User", back_populates="files")
    folder = relationship("Folder", back_populates="files")
    permissions = relationship("FilePermission", back_populates="file", cascade="all, delete-orphan")
