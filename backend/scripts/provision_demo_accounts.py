"""
Restricted CLI script to idempotently provision TrustShare's four demonstration accounts:
  1. User (Individual Vault)
  2. Organization (Workspace, Team & Shared Folder)
  3. External User (Collaborator / Guest Sandbox)
  4. Administrator (only when explicitly requested via --include-admin)

Safety rules:
- Never auto-creates privileged accounts during public HTTP requests.
- Never prints plaintext passwords or secrets to stdout.
- Refuses --dev-defaults when ENVIRONMENT=production.
"""
import argparse
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.core.config import settings
from app.core.database import Base, SessionLocal, ensure_milestone2_schema, engine
from app.core.security import get_password_hash
from app.models import *  # noqa: F401, F403
from app.models.folder import Folder
from app.models.organization import FolderPermission, Organization, Team, TeamMember
from app.models.user import User
from app.services.organization_service import create_organization_with_owner, get_primary_organization_membership


def _upsert_user(
    db,
    *,
    email: str,
    full_name: str,
    role: str,
    account_type: str,
    password: str | None,
) -> tuple[User, str]:
    clean_email = email.lower().strip()
    user = db.query(User).filter(User.email == clean_email).first()
    if user:
        updated = False
        if not user.is_active:
            user.is_active = True
            updated = True
        if not getattr(user, "email_verified", False):
            user.email_verified = True
            updated = True
        if getattr(user, "account_type", None) != account_type:
            user.account_type = account_type
            updated = True
        if user.role != role:
            user.role = role
            updated = True
        if updated:
            db.add(user)
            db.commit()
            db.refresh(user)
            return user, "updated"
        return user, "existing"

    if not password:
        raise ValueError(f"Cannot create missing user '{clean_email}' without an explicit password.")

    user = User(
        email=clean_email,
        full_name=full_name,
        hashed_password=get_password_hash(password),
        role=role,
        account_type=account_type,
        auth_provider="local",
        email_verified=True,
        storage_quota_bytes=settings.DEFAULT_STORAGE_QUOTA_BYTES,
        storage_used_bytes=0,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user, "created"


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision TrustShare four-role demo accounts safely.")
    parser.add_argument(
        "--dev-defaults",
        action="store_true",
        help="Use standard local-development demo emails and passwords (forbidden in production).",
    )
    parser.add_argument(
        "--include-admin",
        action="store_true",
        help="Also verify or provision the Administrator account.",
    )
    parser.add_argument(
        "--confirm-production",
        action="store_true",
        help="Required confirmation flag before running in ENVIRONMENT=production.",
    )
    args = parser.parse_args()

    if settings.is_production and args.dev_defaults:
        print("ERROR: --dev-defaults is strictly forbidden when ENVIRONMENT=production.")
        return 1
    if settings.is_production and not args.confirm_production:
        print("ERROR: Refusing to run in ENVIRONMENT=production without --confirm-production.")
        return 1

    user_email = (settings.DEMO_USER_EMAIL or ("intern@trustshare.io" if args.dev_defaults else "")).strip()
    user_password = settings.DEMO_USER_PASSWORD or ("UserPassword123!" if args.dev_defaults else None)

    org_email = (settings.DEMO_ORG_EMAIL or ("org.demo@trustshare.io" if args.dev_defaults else "")).strip()
    org_password = settings.DEMO_ORG_PASSWORD or ("OrgPassword123!" if args.dev_defaults else None)

    ext_email = (settings.DEMO_EXTERNAL_EMAIL or ("guest@trustshare.io" if args.dev_defaults else "")).strip()
    ext_password = settings.DEMO_EXTERNAL_PASSWORD or ("GuestPassword123!" if args.dev_defaults else None)

    admin_email = (settings.DEMO_ADMIN_EMAIL or ("admin@trustshare.io" if args.dev_defaults else "")).strip()
    admin_password = os.environ.get("DEMO_ADMIN_PASSWORD") or ("AdminPassword123!" if args.dev_defaults else None)

    Base.metadata.create_all(bind=engine)
    ensure_milestone2_schema(engine)

    db = SessionLocal()
    try:
        if user_email:
            ind_user, state = _upsert_user(
                db,
                email=user_email,
                full_name="Cibi K (Intern)",
                role="User",
                account_type="individual",
                password=user_password,
            )
            print(f"[Individual User] {ind_user.email}: {state}")

        if org_email:
            org_user, state = _upsert_user(
                db,
                email=org_email,
                full_name="Acme Workspace Owner",
                role="Organization",
                account_type="organization",
                password=org_password,
            )
            pair = get_primary_organization_membership(db, org_user)
            if not pair:
                org = create_organization_with_owner(
                    db,
                    owner_user=org_user,
                    name="Acme Demo Workspace",
                    business_email=org_user.email,
                    description="Demonstration organization workspace with teams and shared folders.",
                )
            else:
                org, _ = pair

            team = (
                db.query(Team)
                .filter(Team.organization_id == org.id, Team.name == "Security Engineering", Team.is_active == True)
                .first()
            )
            if not team:
                team = Team(
                    organization_id=org.id,
                    name="Security Engineering",
                    description="Core security review & engineering collaborators.",
                    created_by_user_id=org_user.id,
                    is_active=True,
                )
                db.add(team)
                db.flush()
                db.add(
                    TeamMember(
                        team_id=team.id,
                        organization_id=org.id,
                        user_id=org_user.id,
                        team_role="admin",
                    )
                )
                db.commit()

            shared_folder = (
                db.query(Folder)
                .filter(Folder.organization_id == org.id, Folder.name == "Shared Org Docs")
                .first()
            )
            if not shared_folder:
                shared_folder = Folder(
                    owner_id=org_user.id,
                    organization_id=org.id,
                    name="Shared Org Docs",
                    color_code="#15803D",
                )
                db.add(shared_folder)
                db.commit()
                db.refresh(shared_folder)

            fp = (
                db.query(FolderPermission)
                .filter(
                    FolderPermission.folder_id == shared_folder.id,
                    FolderPermission.team_id == team.id,
                    FolderPermission.is_revoked == False,
                )
                .first()
            )
            if not fp:
                db.add(
                    FolderPermission(
                        folder_id=shared_folder.id,
                        organization_id=org.id,
                        team_id=team.id,
                        created_by_user_id=org_user.id,
                        access_level="editor",
                        is_revoked=False,
                    )
                )
                db.commit()
            print(f"[Organization] {org_user.email}: {state} (org='{org.name}', team='{team.name}')")

        if ext_email:
            ext_user, state = _upsert_user(
                db,
                email=ext_email,
                full_name="Guest Auditor",
                role="Guest",
                account_type="external",
                password=ext_password,
            )
            print(f"[External User] {ext_user.email}: {state}")

        if args.include_admin:
            if not admin_email:
                print("[Administrator] Skipped: no DEMO_ADMIN_EMAIL provided.")
            else:
                adm_user, state = _upsert_user(
                    db,
                    email=admin_email,
                    full_name="Admin Security Lead",
                    role="Admin",
                    account_type="admin",
                    password=admin_password,
                )
                print(f"[Administrator] {adm_user.email}: {state}")
        else:
            print("[Administrator] Skipped (--include-admin not passed).")
    finally:
        db.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
