from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from typing import List, Optional
from app.core.database import get_db
from app.models.folder import Folder
from app.models.file import File
from app.models.user import User
from app.schemas.folder_schema import FolderCreate, FolderResponse, FolderUpdate
from app.services.audit_service import record_event
from app.services.auth_service import get_current_user, require_not_guest
from app.services.organization_service import require_org_membership

router = APIRouter()


def _validate_folder_parent(
    db: Session,
    parent_id: Optional[str],
    owner_id: str,
    organization_id: Optional[str] = None,
    request: Optional[Request] = None,
    self_folder_id: Optional[str] = None,
) -> Optional[str]:
    """Validate parent folder existence, owner/organization isolation, and non-circular ancestry."""
    clean_parent_id = (parent_id or "").strip() or None
    if clean_parent_id is None:
        return None
    if self_folder_id and clean_parent_id == self_folder_id:
        raise HTTPException(status_code=400, detail="A folder cannot be its own parent.")

    parent = db.query(Folder).filter(Folder.id == clean_parent_id).first()
    if not parent:
        raise HTTPException(status_code=404, detail="Parent folder not found.")
    if organization_id:
        same_scope = parent.organization_id == organization_id
    else:
        same_scope = (parent.organization_id is None) and (parent.owner_id == owner_id)
    if not same_scope:
        record_event(
            db,
            action="UNAUTHORIZED_ACCESS",
            details=f"Blocked cross-user parent folder reference '{clean_parent_id}'",
            user_id=owner_id,
            organization_id=organization_id,
            resource=f"folder:{clean_parent_id}",
            status="DENIED",
            activity_category="SECURITY",
            request=request,
            isolated=True,
        )
        raise HTTPException(status_code=404, detail="Parent folder not found.")

    if self_folder_id:
        visited = {self_folder_id}
        curr = parent
        while curr is not None:
            if curr.id in visited:
                raise HTTPException(status_code=400, detail="Circular folder nesting is not permitted.")
            visited.add(curr.id)
            if not curr.parent_id:
                break
            if organization_id:
                curr = db.query(Folder).filter(Folder.id == curr.parent_id, Folder.organization_id == organization_id).first()
            else:
                curr = db.query(Folder).filter(Folder.id == curr.parent_id, Folder.owner_id == owner_id, Folder.organization_id.is_(None)).first()

    return clean_parent_id

@router.get("/", response_model=List[FolderResponse])
def get_user_folders(
    request: Request,
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    organization_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve personal or organization-scoped folders."""
    if workspace == "organization" or organization_id:
        org, _member = require_org_membership(
            db,
            user=current_user,
            organization_id=organization_id,
            request=request,
        )
        folders = db.query(Folder).filter(Folder.organization_id == org.id).all()
    else:
        folders = (
            db.query(Folder)
            .filter(Folder.owner_id == current_user.id, Folder.organization_id.is_(None))
            .all()
        )
    results = []
    for f in folders:
        count = db.query(File).filter(File.folder_id == f.id, File.is_trashed == False).count()
        results.append(FolderResponse(
            id=f.id,
            owner_id=f.owner_id,
            parent_id=f.parent_id,
            organization_id=f.organization_id,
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
    workspace: str = Query("personal", pattern="^(personal|organization)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Create a new personal or organization folder (Restricted for External/Guest & org viewers)."""
    resolved_org_id = None
    if workspace == "organization" or folder_in.organization_id:
        org, _member = require_org_membership(
            db,
            user=current_user,
            organization_id=folder_in.organization_id,
            allowed_roles=("owner", "manager", "member"),
            request=request,
        )
        resolved_org_id = org.id

    validated_parent_id = _validate_folder_parent(
        db,
        folder_in.parent_id,
        current_user.id,
        organization_id=resolved_org_id,
        request=request,
    )
    cleaned_name = folder_in.name.strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="Folder name cannot be empty.")

    dup_q = db.query(Folder).filter(
        Folder.parent_id == validated_parent_id,
        Folder.name == cleaned_name,
    )
    if resolved_org_id:
        dup_q = dup_q.filter(Folder.organization_id == resolved_org_id)
    else:
        dup_q = dup_q.filter(Folder.owner_id == current_user.id, Folder.organization_id.is_(None))
    if dup_q.first():
        raise HTTPException(
            status_code=400,
            detail="A folder with this name already exists at this location."
        )

    new_folder = Folder(
        owner_id=current_user.id,
        parent_id=validated_parent_id,
        organization_id=resolved_org_id,
        name=cleaned_name,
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
        organization_id=resolved_org_id,
        resource=new_folder.name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )
    
    return FolderResponse(
        id=new_folder.id,
        owner_id=new_folder.owner_id,
        parent_id=new_folder.parent_id,
        organization_id=new_folder.organization_id,
        name=new_folder.name,
        color_code=new_folder.color_code,
        created_at=new_folder.created_at,
        updated_at=new_folder.updated_at,
        file_count=0
    )


@router.patch("/{folder_id}", response_model=FolderResponse)
def update_folder(
    folder_id: str,
    folder_in: FolderUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest),
):
    """Rename or update tag color of a personal or organization folder."""
    folder = db.query(Folder).filter(Folder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")
    if folder.organization_id:
        require_org_membership(
            db,
            user=current_user,
            organization_id=folder.organization_id,
            allowed_roles=("owner", "manager", "member"),
            request=request,
        )
    elif folder.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Folder not found")

    changes = []
    if folder_in.name is not None:
        cleaned_name = folder_in.name.strip()
        if not cleaned_name:
            raise HTTPException(status_code=400, detail="Folder name cannot be empty.")
        if cleaned_name != folder.name:
            dup_q = db.query(Folder).filter(
                Folder.parent_id == folder.parent_id,
                Folder.name == cleaned_name,
                Folder.id != folder.id,
            )
            if folder.organization_id:
                dup_q = dup_q.filter(Folder.organization_id == folder.organization_id)
            else:
                dup_q = dup_q.filter(Folder.owner_id == current_user.id, Folder.organization_id.is_(None))
            if dup_q.first():
                raise HTTPException(
                    status_code=400,
                    detail="A folder with this name already exists at this location.",
                )
            changes.append(f"renamed '{folder.name}'->'{cleaned_name}'")
            folder.name = cleaned_name

    if folder_in.color_code is not None and folder_in.color_code.strip():
        new_color = folder_in.color_code.strip()[:20]
        if new_color != folder.color_code:
            changes.append(f"color->{new_color}")
            folder.color_code = new_color

    if folder_in.parent_id is not None:
        new_parent_id = _validate_folder_parent(
            db,
            folder_in.parent_id,
            current_user.id,
            organization_id=folder.organization_id,
            request=request,
            self_folder_id=folder.id,
        )
        if new_parent_id != folder.parent_id:
            dup_move_q = db.query(Folder).filter(
                Folder.parent_id == new_parent_id,
                Folder.name == folder.name,
                Folder.id != folder.id,
            )
            if folder.organization_id:
                dup_move_q = dup_move_q.filter(Folder.organization_id == folder.organization_id)
            else:
                dup_move_q = dup_move_q.filter(Folder.owner_id == current_user.id, Folder.organization_id.is_(None))
            if dup_move_q.first():
                raise HTTPException(
                    status_code=400,
                    detail="A folder with this name already exists at the destination location.",
                )
            changes.append(f"moved parent->{new_parent_id or 'root'}")
            folder.parent_id = new_parent_id

    db.add(folder)
    record_event(
        db,
        action="FOLDER_UPDATED",
        details=f"Updated folder '{folder.name}' ({', '.join(changes) if changes else 'no changes'})",
        user=current_user,
        organization_id=folder.organization_id,
        resource=folder.name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
        commit=False,
    )
    db.commit()
    db.refresh(folder)

    file_count = db.query(File).filter(File.folder_id == folder.id, File.is_trashed == False).count()
    return FolderResponse(
        id=folder.id,
        owner_id=folder.owner_id,
        parent_id=folder.parent_id,
        organization_id=folder.organization_id,
        name=folder.name,
        color_code=folder.color_code,
        created_at=folder.created_at,
        updated_at=folder.updated_at,
        file_count=file_count,
    )

@router.delete("/{folder_id}", status_code=status.HTTP_200_OK)
def delete_folder(
    folder_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_not_guest)
):
    """Delete a folder. Files inside are safely moved to root."""
    folder = db.query(Folder).filter(Folder.id == folder_id).first()
    if not folder:
        raise HTTPException(status_code=404, detail="Folder not found")
    if folder.organization_id:
        allowed = ("owner", "manager") if folder.owner_id != current_user.id else ("owner", "manager", "member")
        require_org_membership(
            db,
            user=current_user,
            organization_id=folder.organization_id,
            allowed_roles=allowed,
            request=request,
        )
    elif folder.owner_id != current_user.id:
        raise HTTPException(status_code=404, detail="Folder not found")

    folder_name = folder.name
    folder_org_id = folder.organization_id
    # Unlink files inside folder so they are not deleted
    db.query(File).filter(File.folder_id == folder_id).update({"folder_id": None})
    db.delete(folder)
    db.commit()

    record_event(
        db,
        action="FOLDER_DELETED",
        details=f"Deleted folder '{folder_name}'",
        user=current_user,
        organization_id=folder_org_id,
        resource=folder_name,
        status="SUCCESS",
        activity_category="FILE",
        request=request,
    )

    return {"message": f"Folder '{folder_name}' deleted successfully"}
