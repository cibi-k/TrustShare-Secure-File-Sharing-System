from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class ActivityAuditItem(BaseModel):
    id: str
    user_id: Optional[str] = None
    username: Optional[str] = None
    user_email: str
    user_name: str
    file_id: Optional[str] = None
    action: str
    event_type: str
    activity_category: str = "SYSTEM"
    resource: Optional[str] = None
    status: str = "SUCCESS"
    ip_address: Optional[str] = None
    details: Optional[str] = None
    created_at: Optional[datetime] = None


class ActivitySummaryStats(BaseModel):
    total_activities: int = 0
    login_activities: int = 0
    failed_logins: int = 0
    file_activities: int = 0
    sharing_activities: int = 0
    unauthorized_attempts: int = 0
    admin_activities: int = 0


class PaginatedActivityAuditResponse(BaseModel):
    items: List[ActivityAuditItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    scope: str = "mine"
    summary: ActivitySummaryStats
