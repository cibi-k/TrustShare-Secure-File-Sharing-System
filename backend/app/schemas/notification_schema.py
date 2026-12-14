from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class NotificationItem(BaseModel):
    id: str
    recipient_user_id: str
    notification_type: str
    severity: str = "INFO"
    title: str
    description: str
    resource: Optional[str] = None
    is_read: bool
    read_at: Optional[datetime] = None
    is_admin_alert: bool = False
    delivery_channel: str = "in_app"
    delivery_status: str = "DELIVERED"
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class PaginatedNotificationResponse(BaseModel):
    items: List[NotificationItem]
    total: int
    unread_count: int
    page: int
    page_size: int
    total_pages: int


class UnreadCountResponse(BaseModel):
    unread_count: int


class SecurityEventItem(BaseModel):
    id: str
    event_type: str
    severity: str
    user_id: Optional[str] = None
    username: Optional[str] = None
    ip_address: Optional[str] = None
    resource: Optional[str] = None
    description: str
    detection_reason: str
    occurrence_count: int = 1
    status: str = "OPEN"
    notification_dispatched: bool = False
    detected_at: Optional[datetime] = None
    last_seen_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class SecuritySeverityCounts(BaseModel):
    LOW: int = 0
    MEDIUM: int = 0
    HIGH: int = 0
    CRITICAL: int = 0
    open_count: int = 0
    total: int = 0


class PaginatedSecurityEventResponse(BaseModel):
    items: List[SecurityEventItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    counts: SecuritySeverityCounts


class SecurityEventStatusUpdate(BaseModel):
    status: str  # OPEN | ACKNOWLEDGED | RESOLVED
