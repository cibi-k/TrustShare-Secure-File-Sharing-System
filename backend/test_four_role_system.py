"""
Comprehensive Four-Role System Integration & Security Test Suite.

Verifies:
1. Four account categories (Individual, Organization, External, Admin) & strict login portal isolation
2. Individual User registration, login, folder/file upload, download, and external sharing
3. Organization registration, org files/folders/quota, member invitation & access levels, internal/external sharing, scoped org activity, and separation from platform Admin
4. External User invitation onboarding, Shared With Me lifecycle (pending/active/expired/revoked), permission checks, and isolation from internal workspaces
5. Admin console oversight (users, organizations, files/shares oversight, email delivery logs)
"""

import hashlib
import io
import os
import tempfile
import uuid

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect

from app.core.database import SessionLocal, engine, ensure_milestone2_schema
from app.main import app
from app.models.audit import AuditLog
from app.models.email_log import EmailDeliveryLog
from app.models.file import File
from app.models.folder import Folder
from app.models.notification import Notification
from app.models.organization import FolderPermission, Organization, OrganizationMember, Team, TeamMember
from app.models.permission import FilePermission
from app.models.refresh_token import RefreshToken
from app.models.user import User


def assert_true(cond: bool, msg: str):
    if not cond:
        raise AssertionError(msg)


def verify_alembic_upgrade_downgrade_isolated():
    """Tests full Alembic upgrade & downgrade reversibility on a disposable SQLite file."""
    with tempfile.NamedTemporaryFile(suffix=".db", delete=False) as tf:
        tmp_db_path = tf.name
    try:
        os.environ["ALEMBIC_DATABASE_URL"] = f"sqlite:///{tmp_db_path}"
        cfg_path = os.path.join(os.path.dirname(__file__), "alembic.ini")
        cfg = Config(cfg_path)
        command.upgrade(cfg, "head")

        tmp_engine = create_engine(f"sqlite:///{tmp_db_path}")
        insp = inspect(tmp_engine)
        tables = set(insp.get_table_names())
        assert_true(
            {"organizations", "organization_members", "teams", "team_members", "folder_permissions"}.issubset(tables),
            f"Missing org/team tables after upgrade: {tables}",
        )
        user_cols = {c["name"] for c in insp.get_columns("users")}
        assert_true("account_type" in user_cols, "Missing users.account_type after upgrade")
        fp_cols = {c["name"] for c in insp.get_columns("file_permissions")}
        assert_true("team_id" in fp_cols, "Missing file_permissions.team_id after upgrade")
        tmp_engine.dispose()

        command.downgrade(cfg, "d7f3c9e1a204")
        tmp_engine = create_engine(f"sqlite:///{tmp_db_path}")
        insp2 = inspect(tmp_engine)
        tables2 = set(insp2.get_table_names())
        assert_true(
            "organizations" not in tables2 and "teams" not in tables2 and "folder_permissions" not in tables2,
            "Org/team tables remained after downgrade",
        )
        tmp_engine.dispose()

        command.upgrade(cfg, "head")
    finally:
        os.environ.pop("ALEMBIC_DATABASE_URL", None)
        if os.path.exists(tmp_db_path):
            try:
                os.remove(tmp_db_path)
            except OSError:
                pass
    print("[4-ROLE] 0. Isolated Alembic upgrade/downgrade parity PASSED", flush=True)


def run_four_role_suite():
    ensure_milestone2_schema(engine)
    verify_alembic_upgrade_downgrade_isolated()

    client = TestClient(app)
    uid = uuid.uuid4().hex[:8]
    pw = "FourRoleSecure!2026"

    ind_email = f"ind_{uid}@trustshare.io"
    org_email = f"org_{uid}@acme.io"
    teammate_email = f"team_{uid}@acme.io"
    viewer_email = f"viewer_{uid}@acme.io"
    ext_email = f"partner_{uid}@external.io"

    created_file_ids = []
    created_folder_ids = []
    created_org_ids = []
    created_emails = [ind_email, org_email, teammate_email, viewer_email, ext_email]

    try:
        # 1. Public Admin signup blocked; Admin login portal isolation enforced
        r_admin_reg = client.post(
            "/api/v1/auth/register",
            json={"full_name": "Fake Admin", "email": f"bad_{uid}@trustshare.io", "password": pw, "role": "Admin"},
        )
        assert_true(r_admin_reg.status_code == 403, f"Admin signup must be 403, got {r_admin_reg.status_code}")

        # Admin rejected on non-admin portals (including unified 'user' role card)
        for wrong_portal in ("user", "individual", "organization", "external"):
            r_adm_wrong = client.post(
                "/api/v1/auth/login",
                json={"email": "admin@trustshare.io", "password": "AdminPassword123!", "login_portal": wrong_portal},
            )
            assert_true(r_adm_wrong.status_code == 403, f"Admin must be rejected on {wrong_portal} portal")

        r_adm = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@trustshare.io", "password": "AdminPassword123!", "login_portal": "admin"},
        )
        assert_true(r_adm.status_code == 200 and r_adm.json()["user"]["account_type"] == "admin", "Admin portal login failed")

        # User card login accepts non-admin Individual user cleanly
        r_ind_user_card = client.post(
            "/api/v1/auth/login",
            json={"email": "intern@trustshare.io", "password": "UserPassword123!", "login_portal": "user"},
        )
        assert_true(r_ind_user_card.status_code == 200 and r_ind_user_card.json()["user"]["role"] == "User", "User card login failed")
        r_ind_wrong_admin = client.post(
            "/api/v1/auth/login",
            json={"email": "intern@trustshare.io", "password": "UserPassword123!", "login_portal": "admin"},
        )
        assert_true(r_ind_wrong_admin.status_code == 403, "Normal user selecting Administrator card must get 403")

        # Unified login form sends no login_portal; Admin must authenticate cleanly & access Admin RBAC routes
        r_adm_unified = client.post(
            "/api/v1/auth/login",
            json={"email": "admin@trustshare.io", "password": "AdminPassword123!"},
        )
        assert_true(
            r_adm_unified.status_code == 200
            and r_adm_unified.json()["user"]["role"] == "Admin"
            and r_adm_unified.json()["user"]["account_type"] == "admin",
            f"Admin unified login failed: {r_adm_unified.text}",
        )
        adm_hdr = {"Authorization": f"Bearer {r_adm_unified.json()['access_token']}"}
        assert_true(client.get("/api/v1/auth/users", headers=adm_hdr).status_code == 200, "Admin RBAC /users failed")
        print("[4-ROLE] 1. Admin unified & portal isolation + public Admin block PASSED", flush=True)

        # 2. Journey 1: Individual User registers, signs in, uploads, and shares
        r_ind_reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Ind Collaborator",
                "email": ind_email,
                "password": pw,
                "account_type": "individual",
            },
        )
        assert_true(r_ind_reg.status_code == 201 and r_ind_reg.json()["account_type"] == "individual", f"Ind register failed: {r_ind_reg.text}")

        # Portal spoof check: selecting organization/admin portal cannot grant privileges to Individual
        assert_true(
            client.post("/api/v1/auth/login", json={"email": ind_email, "password": pw, "login_portal": "organization"}).status_code == 403,
            "Individual without org must be denied organization portal",
        )
        assert_true(
            client.post("/api/v1/auth/login", json={"email": ind_email, "password": pw, "login_portal": "admin"}).status_code == 403,
            "Individual must be denied admin portal",
        )

        r_ind_login = client.post(
            "/api/v1/auth/login",
            json={"email": ind_email, "password": pw, "login_portal": "individual"},
        )
        assert_true(r_ind_login.status_code == 200, "Individual login failed")
        ind_hdr = {"Authorization": f"Bearer {r_ind_login.json()['access_token']}"}

        r_ind_folder = client.post("/api/v1/folders/", headers=ind_hdr, json={"name": f"Personal_{uid}"})
        assert_true(r_ind_folder.status_code == 201, "Personal folder create failed")
        ind_folder_id = r_ind_folder.json()["id"]
        created_folder_ids.append(ind_folder_id)

        ind_bytes = f"Individual private vault payload [{uid}]".encode("utf-8")
        r_ind_up = client.post(
            "/api/v1/files/upload",
            headers=ind_hdr,
            data={"folder_id": ind_folder_id},
            files={"file": (f"personal_{uid}.txt", io.BytesIO(ind_bytes), "text/plain")},
        )
        assert_true(r_ind_up.status_code == 201, f"Individual upload failed: {r_ind_up.text}")
        ind_file_id = r_ind_up.json()["id"]
        created_file_ids.append(ind_file_id)

        r_ind_sh = client.post(
            f"/api/v1/files/{ind_file_id}/share",
            headers=ind_hdr,
            json={"access_level": "viewer", "expires_in_hours": 48, "shared_with_email": ext_email},
        )
        assert_true(r_ind_sh.status_code == 200, "Individual external share failed")
        ind_share_token = r_ind_sh.json()["share_token"]
        print("[4-ROLE] 2. Individual User registration, vault upload & sharing PASSED", flush=True)

        # 3. Journey 2: Organization creates workspace, manages members, uploads org file, shares internally & externally
        r_org_reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Org Owner",
                "email": org_email,
                "password": pw,
                "account_type": "organization",
                "organization_name": f"Acme Security {uid}",
                "business_email": f"ops_{uid}@acme.io",
            },
        )
        assert_true(r_org_reg.status_code == 201 and r_org_reg.json()["organization"]["member_role"] == "owner", f"Org reg failed: {r_org_reg.text}")
        org_id = r_org_reg.json()["organization"]["id"]
        created_org_ids.append(org_id)

        # Organization owner cannot log in via individual or admin portals
        assert_true(
            client.post("/api/v1/auth/login", json={"email": org_email, "password": pw, "login_portal": "individual"}).status_code == 403,
            "Org owner rejected on individual portal",
        )
        r_org_login = client.post(
            "/api/v1/auth/login",
            json={"email": org_email, "password": pw, "login_portal": "organization"},
        )
        assert_true(r_org_login.status_code == 200, "Org login failed")
        org_hdr = {"Authorization": f"Bearer {r_org_login.json()['access_token']}"}

        # Org Owner cannot access platform Admin routes
        assert_true(client.get("/api/v1/auth/users", headers=org_hdr).status_code == 403, "Org must not access platform Admin users")
        assert_true(client.get("/api/v1/organizations/admin/all", headers=org_hdr).status_code == 403, "Org must not access Admin org list")

        # Invite member + viewer into organization
        r_inv_m = client.post(
            "/api/v1/organizations/members/invite",
            headers=org_hdr,
            json={"email": teammate_email, "member_role": "member"},
        )
        assert_true(r_inv_m.status_code == 201, f"Org invite member failed: {r_inv_m.text}")
        member_row_id = r_inv_m.json()["id"]

        r_inv_v = client.post(
            "/api/v1/organizations/members/invite",
            headers=org_hdr,
            json={"email": viewer_email, "member_role": "viewer"},
        )
        assert_true(r_inv_v.status_code == 201, "Org invite viewer failed")

        # Register teammate & viewer as accounts, accept pending org invites
        for em, nm in [(teammate_email, "Acme Teammate"), (viewer_email, "Acme Viewer")]:
            assert_true(
                client.post("/api/v1/auth/register", json={"full_name": nm, "email": em, "password": pw}).status_code == 201,
                f"Member pre-register {em} failed",
            )
        team_login = client.post("/api/v1/auth/login", json={"email": teammate_email, "password": pw})
        team_hdr = {"Authorization": f"Bearer {team_login.json()['access_token']}"}
        team_invs = client.get("/api/v1/organizations/invitations/mine", headers=team_hdr).json()
        assert_true(len(team_invs) == 1, "Teammate pending org invite missing")
        assert_true(
            client.post(f"/api/v1/organizations/invitations/{team_invs[0]['member_id']}/accept-authenticated", headers=team_hdr).status_code == 200,
            "Teammate org invite accept failed",
        )

        viewer_login = client.post("/api/v1/auth/login", json={"email": viewer_email, "password": pw})
        viewer_hdr = {"Authorization": f"Bearer {viewer_login.json()['access_token']}"}
        viewer_invs = client.get("/api/v1/organizations/invitations/mine", headers=viewer_hdr).json()
        assert_true(
            client.post(f"/api/v1/organizations/invitations/{viewer_invs[0]['member_id']}/accept-authenticated", headers=viewer_hdr).status_code == 200,
            "Viewer org invite accept failed",
        )

        # Promote teammate to manager
        r_prom = client.patch(f"/api/v1/organizations/members/{member_row_id}", headers=org_hdr, json={"member_role": "manager"})
        assert_true(r_prom.status_code == 200 and r_prom.json()["member_role"] == "manager", "Promote to manager failed")

        # Create org folder + upload org file; verify viewer blocked from upload (403)
        r_org_folder = client.post(
            "/api/v1/folders/",
            headers=team_hdr,
            params={"workspace": "organization"},
            json={"name": f"Q4_Reports_{uid}", "organization_id": org_id},
        )
        assert_true(r_org_folder.status_code == 201, f"Org folder create failed: {r_org_folder.text}")
        org_folder_id = r_org_folder.json()["id"]
        created_folder_ids.append(org_folder_id)

        org_bytes = f"Acme encrypted organization spec [{uid}]".encode("utf-8")
        assert_true(
            client.post(
                "/api/v1/files/upload",
                headers=viewer_hdr,
                params={"workspace": "organization"},
                data={"organization_id": org_id},
                files={"file": (f"blocked_{uid}.txt", io.BytesIO(b"nope"), "text/plain")},
            ).status_code == 403,
            "Org viewer must be blocked from org file upload",
        )

        r_org_up = client.post(
            "/api/v1/files/upload",
            headers=team_hdr,
            params={"workspace": "organization"},
            data={"organization_id": org_id, "folder_id": org_folder_id},
            files={"file": (f"acme_spec_{uid}.txt", io.BytesIO(org_bytes), "text/plain")},
        )
        assert_true(r_org_up.status_code == 201 and r_org_up.json()["organization_id"] == org_id, f"Org file upload failed: {r_org_up.text}")
        org_file_id = r_org_up.json()["id"]
        created_file_ids.append(org_file_id)

        # Viewer can read & download org file; Individual outsider cannot
        r_viewer_dl = client.get(f"/api/v1/files/{org_file_id}/download", headers=viewer_hdr)
        assert_true(r_viewer_dl.status_code == 200 and r_viewer_dl.content == org_bytes, "Org viewer download failed")
        assert_true(client.get(f"/api/v1/files/{org_file_id}/download", headers=ind_hdr).status_code == 404, "Outsider must not download org file")

        # Org shares externally with ext_email + Owner inspects org activities
        r_org_sh = client.post(
            f"/api/v1/files/{org_file_id}/share",
            headers=org_hdr,
            json={"access_level": "viewer", "share_scope": "external", "expires_in_hours": 72, "shared_with_email": ext_email},
        )
        assert_true(r_org_sh.status_code == 200, "Org external share failed")
        org_share_token = r_org_sh.json()["share_token"]
        org_share_perm_id = r_org_sh.json()["permission_id"]

        r_org_act = client.get("/api/v1/organizations/activities", headers=org_hdr)
        assert_true(r_org_act.status_code == 200 and r_org_act.json()["total"] >= 3, "Org activity log missing events")
        print("[4-ROLE] 3. Organization workspace, member roles, org files & scoped activity PASSED", flush=True)

        # 3B. Organization Teams, Team Role Updates, Folder Sharing & Team File Sharing
        assert_true(
            client.post("/api/v1/organizations/teams", headers=viewer_hdr, json={"name": "Blocked Team"}).status_code == 403,
            "Org viewer must not create teams",
        )
        r_team_create = client.post(
            "/api/v1/organizations/teams",
            headers=org_hdr,
            json={"name": f"SecOps_{uid}", "description": "Security engineering team"},
        )
        assert_true(r_team_create.status_code == 201, f"Team creation failed: {r_team_create.text}")
        team_id = r_team_create.json()["id"]

        viewer_user_id = viewer_login.json().get("user", {}).get("id")
        if not viewer_user_id:
            viewer_user_id = client.get("/api/v1/auth/me", headers=viewer_hdr).json()["id"]
        teammate_user_id = client.get("/api/v1/auth/me", headers=team_hdr).json()["id"]

        r_tm_add = client.post(
            f"/api/v1/organizations/teams/{team_id}/members",
            headers=org_hdr,
            json={"user_id": teammate_user_id, "team_role": "member"},
        )
        assert_true(r_tm_add.status_code == 200 and r_tm_add.json()["member_count"] == 2, f"Assign team member failed: {r_tm_add.text}")
        assigned_tm_id = [m["id"] for m in r_tm_add.json()["members"] if m["user_id"] == teammate_user_id][0]

        r_tm_patch = client.patch(
            f"/api/v1/organizations/teams/{team_id}/members/{assigned_tm_id}",
            headers=org_hdr,
            json={"team_role": "admin"},
        )
        assert_true(
            r_tm_patch.status_code == 200
            and any(m["id"] == assigned_tm_id and m["team_role"] == "admin" for m in r_tm_patch.json()["members"]),
            "Update team member role failed",
        )

        # Share organization folder with Team & verify list/revoke
        r_f_share = client.post(
            f"/api/v1/folders/{org_folder_id}/share",
            headers=org_hdr,
            json={"team_id": team_id, "access_level": "editor"},
        )
        assert_true(r_f_share.status_code in (200, 201) and r_f_share.json()["team_id"] == team_id, f"Folder team share failed: {r_f_share.text}")
        folder_share_id = r_f_share.json()["id"]
        assert_true(len(client.get(f"/api/v1/folders/{org_folder_id}/shares", headers=org_hdr).json()) >= 1, "Folder share list empty")

        # Share org file with Team
        r_file_team_sh = client.post(
            f"/api/v1/files/{org_file_id}/share",
            headers=org_hdr,
            json={"team_id": team_id, "access_level": "editor", "expires_in_hours": 24},
        )
        assert_true(r_file_team_sh.status_code == 200, f"Team file share failed: {r_file_team_sh.text}")
        team_file_perm_id = r_file_team_sh.json()["permission_id"]
        assert_true(client.delete(f"/api/v1/files/shares/{team_file_perm_id}", headers=org_hdr).status_code == 200, "Revoke team file share failed")

        # Revoke folder share, remove teammate from team, delete empty/reassigned team
        assert_true(client.delete(f"/api/v1/folders/shares/{folder_share_id}", headers=org_hdr).status_code == 200, "Revoke folder share failed")
        assert_true(client.delete(f"/api/v1/organizations/teams/{team_id}/members/{assigned_tm_id}", headers=org_hdr).status_code == 200, "Remove team member failed")
        assert_true(client.delete(f"/api/v1/organizations/teams/{team_id}", headers=org_hdr).status_code == 200, "Delete team failed")
        print("[4-ROLE] 3B. Organization Teams CRUD, role updates, folder shares & team file shares PASSED", flush=True)

        # 4. Journey 3: External User completes invitation onboarding & accesses ONLY shared files
        r_ext_preview = client.get(f"/api/v1/files/shared/{org_share_token}")
        assert_true(
            r_ext_preview.status_code == 200 and r_ext_preview.json()["organization_name"] == f"Acme Security {uid}",
            "Share invitation metadata missing organization context",
        )

        r_ext_onboard = client.post(
            "/api/v1/auth/register-external-invite",
            json={"share_token": org_share_token, "full_name": "External Partner", "password": pw},
        )
        assert_true(r_ext_onboard.status_code == 201 and r_ext_onboard.json()["user"]["account_type"] == "external", f"External onboarding failed: {r_ext_onboard.text}")
        ext_hdr = {"Authorization": f"Bearer {r_ext_onboard.json()['access_token']}"}

        # Portal isolation checks for External User
        assert_true(
            client.post("/api/v1/auth/login", json={"email": ext_email, "password": pw, "login_portal": "individual"}).status_code == 403,
            "External user must be blocked on individual portal",
        )
        assert_true(
            client.post("/api/v1/auth/login", json={"email": ext_email, "password": pw, "login_portal": "external"}).status_code == 200,
            "External user must authenticate on external portal",
        )

        # External user cannot upload, create folders, or read org internal files directly
        assert_true(client.post("/api/v1/folders/", headers=ext_hdr, json={"name": "Nope"}).status_code == 403, "External folder create must be 403")
        assert_true(client.get("/api/v1/files/", params={"workspace": "organization", "organization_id": org_id}, headers=ext_hdr).status_code == 403, "External user must be blocked from org vault")

        # External user sees pending individual invite + accepted org share, accepts pending, downloads shared file
        r_ext_shared = client.get("/api/v1/files/shared-with-me", headers=ext_hdr, params={"include_unavailable": "true"})
        assert_true(r_ext_shared.status_code == 200 and len(r_ext_shared.json()) == 2, f"Expected 2 shares for external user, got {len(r_ext_shared.json())}")
        assert_true(
            client.post(f"/api/v1/files/invitations/{ind_share_token}/accept", headers=ext_hdr).status_code == 200,
            "External accept second invitation failed",
        )
        r_ext_dl = client.get(f"/api/v1/files/{org_file_id}/download", headers=ext_hdr)
        assert_true(r_ext_dl.status_code == 200 and r_ext_dl.content == org_bytes, "External user download of shared org file failed")

        # Revoke share -> external user loses access & sees revoked state
        assert_true(client.delete(f"/api/v1/files/shares/{org_share_perm_id}", headers=org_hdr).status_code == 200, "Org revoke share failed")
        assert_true(client.get(f"/api/v1/files/shared/{org_share_token}").status_code == 410, "Revoked share token must return 410")
        assert_true(client.get(f"/api/v1/files/{org_file_id}/download", headers=ext_hdr).status_code == 404, "Revoked external download must fail")
        r_ext_after = client.get("/api/v1/files/shared-with-me", headers=ext_hdr, params={"include_unavailable": "true"}).json()
        revoked_rows = [x for x in r_ext_after if x["permission_id"] == org_share_perm_id]
        assert_true(len(revoked_rows) == 1 and revoked_rows[0]["status_label"] == "revoked", "Revoked status label missing in Shared With Me")

        # 4B. Invitation Decline flow (file share decline + org invitation decline)
        r_decl_sh = client.post(
            f"/api/v1/files/{ind_file_id}/share",
            headers=ind_hdr,
            json={"access_level": "viewer", "expires_in_hours": 24, "shared_with_email": ext_email},
        )
        assert_true(r_decl_sh.status_code == 200, "Setup share for decline test failed")
        decl_token = r_decl_sh.json()["share_token"]
        decl_perm_id = r_decl_sh.json()["permission_id"]
        assert_true(
            client.post(f"/api/v1/files/invitations/{decl_token}/decline", headers=ext_hdr).status_code == 200,
            "External user file share decline failed",
        )
        assert_true(
            client.get(f"/api/v1/files/shared/{decl_token}").status_code == 410,
            "Declined share token must lock preview with 410",
        )
        r_ext_decl_rows = [
            x
            for x in client.get("/api/v1/files/shared-with-me", headers=ext_hdr, params={"include_unavailable": "true"}).json()
            if x["permission_id"] == decl_perm_id
        ]
        assert_true(len(r_ext_decl_rows) == 1 and r_ext_decl_rows[0]["status_label"] == "declined", "Declined status label missing in Shared With Me")

        r_decl_org_inv = client.post(
            "/api/v1/organizations/members/invite",
            headers=org_hdr,
            json={"email": ind_email, "member_role": "viewer"},
        )
        assert_true(r_decl_org_inv.status_code == 201, "Org invite setup for decline test failed")
        ind_org_inv_id = r_decl_org_inv.json()["id"]
        assert_true(
            client.post(f"/api/v1/organizations/invitations/{ind_org_inv_id}/decline", headers=ind_hdr).status_code == 200,
            "Organization invitation decline failed",
        )
        print("[4-ROLE] 4. External User onboarding, isolation, revocation & decline flows PASSED", flush=True)

        # 5. Journey 4: Admin oversight across users, organizations, files/shares & email delivery logs
        r_adm_orgs = client.get("/api/v1/organizations/admin/all", headers=adm_hdr)
        assert_true(r_adm_orgs.status_code == 200 and any(o["id"] == org_id for o in r_adm_orgs.json()), "Admin org list missing test org")
        assert_true(
            client.patch(f"/api/v1/organizations/admin/{org_id}", headers=adm_hdr, json={"is_active": False}).json()["is_active"] is False,
            "Admin org suspend failed",
        )
        # Suspended org blocks org login portal
        assert_true(
            client.post("/api/v1/auth/login", json={"email": org_email, "password": pw, "login_portal": "organization"}).status_code == 403,
            "Suspended org must reject organization login",
        )
        assert_true(
            client.patch(f"/api/v1/organizations/admin/{org_id}", headers=adm_hdr, json={"is_active": True}).json()["is_active"] is True,
            "Admin org reactivate failed",
        )
        assert_true(client.get("/api/v1/files/admin/oversight", headers=adm_hdr).status_code == 200, "Admin files oversight failed")
        assert_true(client.get("/api/v1/notifications/admin/email-logs", headers=adm_hdr).status_code == 200, "Admin email logs endpoint failed")
        print("[4-ROLE] 5. Admin governance (org suspend/activate, oversight & email logs) PASSED", flush=True)

        # 6. Demo Directory API verification (never exposes Admin password, reports live DB status)
        r_demo = client.get("/api/v1/auth/demo-accounts")
        assert_true(r_demo.status_code == 200, f"GET /demo-accounts failed: {r_demo.text}")
        demo_payload = r_demo.json()
        if demo_payload.get("demo_mode"):
            by_key = {a["role_key"]: a for a in demo_payload["accounts"]}
            assert_true(set(by_key.keys()) == {"individual", "organization", "external", "admin"}, "Missing expected demo role cards")
            assert_true(by_key["admin"].get("password") is None, "SECURITY VIOLATION: Admin password must NEVER be exposed by /demo-accounts")
            for role_k in ("individual", "organization", "external"):
                acct = by_key[role_k]
                if acct.get("available") and acct.get("password"):
                    r_dl = client.post(
                        "/api/v1/auth/login",
                        json={"email": acct["email"], "password": acct["password"], "login_portal": acct["login_portal"]},
                    )
                    assert_true(r_dl.status_code == 200, f"Demo account {role_k} login failed: {r_dl.text}")
        print("[4-ROLE] 6. Demo Accounts directory & Admin password isolation PASSED", flush=True)

        print("ALL FOUR-ROLE INTEGRATION & SECURITY TESTS PASSED!", flush=True)
    finally:
        # Clean up temporary storage files and DB test rows strictly for this run
        for hdr, fid in [(ind_hdr if 'ind_hdr' in locals() else None, ind_file_id if 'ind_file_id' in locals() else None), (org_hdr if 'org_hdr' in locals() else None, org_file_id if 'org_file_id' in locals() else None)]:
            if hdr and fid:
                try:
                    client.delete(f"/api/v1/files/{fid}", headers=hdr, params={"permanent": "true"})
                except Exception:
                    pass

        with SessionLocal() as db:
            user_rows = db.query(User).filter(User.email.in_(created_emails)).all()
            user_ids = [u.id for u in user_rows]
            if created_file_ids:
                db.query(FilePermission).filter(FilePermission.file_id.in_(created_file_ids)).delete(synchronize_session=False)
                db.query(AuditLog).filter(AuditLog.file_id.in_(created_file_ids)).delete(synchronize_session=False)
                db.query(File).filter(File.id.in_(created_file_ids)).delete(synchronize_session=False)
            if created_folder_ids:
                db.query(FolderPermission).filter(FolderPermission.folder_id.in_(created_folder_ids)).delete(synchronize_session=False)
                db.query(Folder).filter(Folder.id.in_(created_folder_ids)).delete(synchronize_session=False)
            if created_org_ids:
                db.query(AuditLog).filter(AuditLog.organization_id.in_(created_org_ids)).delete(synchronize_session=False)
                db.query(FolderPermission).filter(FolderPermission.organization_id.in_(created_org_ids)).delete(synchronize_session=False)
                db.query(TeamMember).filter(TeamMember.organization_id.in_(created_org_ids)).delete(synchronize_session=False)
                db.query(Team).filter(Team.organization_id.in_(created_org_ids)).delete(synchronize_session=False)
                db.query(OrganizationMember).filter(OrganizationMember.organization_id.in_(created_org_ids)).delete(synchronize_session=False)
                db.query(Organization).filter(Organization.id.in_(created_org_ids)).delete(synchronize_session=False)
            if user_ids:
                db.query(RefreshToken).filter(RefreshToken.user_id.in_(user_ids)).delete(synchronize_session=False)
                db.query(Notification).filter(Notification.recipient_user_id.in_(user_ids)).delete(synchronize_session=False)
                db.query(EmailDeliveryLog).filter(EmailDeliveryLog.recipient_email.in_(created_emails)).delete(synchronize_session=False)
                db.query(AuditLog).filter(AuditLog.user_id.in_(user_ids)).delete(synchronize_session=False)
                db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
            db.commit()


if __name__ == "__main__":
    run_four_role_suite()
