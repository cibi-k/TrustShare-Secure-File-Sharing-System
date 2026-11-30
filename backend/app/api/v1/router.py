from fastapi import APIRouter
from app.api.v1.endpoints import auth, files, folders, dashboard, health

api_router = APIRouter()

api_router.include_router(auth.router, prefix="/auth", tags=["Authentication & Access"])
api_router.include_router(folders.router, prefix="/folders", tags=["Folder Hierarchy"])
api_router.include_router(files.router, prefix="/files", tags=["Secure Files Management"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["Analytics & Dashboard"])
api_router.include_router(health.router, prefix="/health", tags=["System & Database Health"])
