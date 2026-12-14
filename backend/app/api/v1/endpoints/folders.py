from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.models.folder import Folder
from app.models.file import File
from app.models.user import User
from app.schemas.folder_schema import FolderCreate, FolderResponse, FolderUpdate
from app.services.audit_service import record_event
from app.services.auth_service import get_current_user, require_not_guest

router = APIRouter()

@router.get("/", response_model=List[FolderResponse])
def get_user_folders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve all folders owned by the authenticated user."""
    folders = db.query(Folder).filter(Folder.owner_id == current_user.id).all()
    results = []
    for f in folders:
        count = db.query(File).filter(File.folder_id == f.id, File.is_trashed == False).count()
        results.append(FolderResponse(
            id=f.id,
            owner_id=f.owner_id,
            parent_id=f.parent_id,
            name=f.name,
            color_code=f.color_code,
            created_at=f.created_at,
            updated_at=f.updated_at,
            file_count=count
        ))
    return results

@router.post("/", response_model=FolderResponse, status_code=status.HTTP_201_CREATED)
def create_folder(
    folder_in: FolderCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Create a new folder (Restricted for Guests)."""
    existing = db.query(Folder).filter(
        Folder.owner_id == current_user.id,
        Folder.parent_id == folder_in.parent_id,
        Folder.name == folder_in.name.strip()
    ).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail="A folder with this name already exists at this location."
        )

    new_folder = Folder(
        owner_id=current_user.id,
        parent_id=folder_in.parent_id,
        name=folder_in.name.strip(),
        color_code=folder_in.color_code or "#15803D"
    )
    db.add(new_folder)
    db.commit()
    db.refresh(new_folder)

    record_event(
        db,
        action="FOLDER_CREATED",
        details=f"Created folder '{new_folder.name}'",
        user=current_user,
        resource=new_folder.name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )
    
    return FolderResponse(
        id=new_folder.id,
        owner_id=new_folder.owner_id,
        parent_id=new_folder.parent_id,
        name=new_folder.name,
        color_code=new_folder.color_code,
        created_at=new_folder.created_at,
        updated_at=new_folder.updated_at,
        file_count=0
    )

@router.delete("/{folder_id}", status_code=status.HTTP_200_OK)
def delete_folder(
    folder_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Delete a folder. Files inside are safely moved to root."""
    folder = db.query(Folder).filter(Folder.id == folder_id, Folder.owner_id == current_user.id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")

    folder_name = folder.name
    # Unlink files inside folder so they are not deleted
    db.query(File).filter(File.folder_id == folder_id).update({"folder_id": None})
    db.delete(folder)
    db.commit()

    record_event(
        db,
        action="FOLDER_DELETED",
        details=f"Deleted folder '{folder_name}'",
        user=current_user,
        resource=folder_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )

    return {"message": f"Folder '{folder_name}' deleted successfully"}
