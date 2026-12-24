from fastapi import APIRouter
from app.api.v1.endpoints import (
    auth,
    files,
    folders,
    organizations,
    dashboard,
    health,
    activities,
    audit_logs,
    notifications,
    reports,
    analytics,
    security,
)

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication & Access"])
api_router.include_router(organizations.router, prefix="/organizations", tags=["Organizations & Team Collaboration"])
api_router.include_router(folders.router, prefix="/folders", tags=["Folder Hierarchy"])
api_router.include_router(files.router, prefix="/files", tags=["Secure Files Management"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["Analytics & Dashboard"])
api_router.include_router(activities.router, prefix="/activities", tags=["Activity Monitoring"])
api_router.include_router(audit_logs.router, prefix="/audit-logs", tags=["Audit Logging Workflows"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Notifications & Security Alerts"])
api_router.include_router(reports.router, prefix="/reports", tags=["File Activity & Security Reports"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Storage Analytics & Usage"])
api_router.include_router(security.router, prefix="/security", tags=["Suspicious Activity Detection"])
api_router.include_router(health.router, prefix="/health", tags=["System & Database Health"])
