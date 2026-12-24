from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class FolderCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    color_code: Optional[str] = "#15803D"
    parent_id: Optional[str] = None
    organization_id: Optional[str] = None

class FolderUpdate(BaseModel):
    name: Optional[str] = None
    color_code: Optional[str] = None
    parent_id: Optional[str] = None

class FolderResponse(BaseModel):
    id: str
    owner_id: str
    parent_id: Optional[str]
    organization_id: Optional[str] = None
    name: str
    color_code: str
    created_at: datetime
    updated_at: datetime
    file_count: Optional[int] = 0

    class Config:
        from_attributes = True
