"""add teams, team members, folder permissions, and team file share reference

Revision ID: f2c8d1e4a906
Revises: e8a4b2c9d103
Create Date: 2026-12-29 10:30:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "f2c8d1e4a906"
down_revision = "e8a4b2c9d103"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "teams" not in existing_tables:
        op.create_table(
            "teams",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("organization_id", sa.String(length=36), nullable=False),
            sa.Column("name", sa.String(length=120), nullable=False),
            sa.Column("description", sa.String(length=300), nullable=True),
            sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
            sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_teams_organization_id", "teams", ["organization_id"])

    if "team_members" not in existing_tables:
        op.create_table(
            "team_members",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("team_id", sa.String(length=36), nullable=False),
            sa.Column("organization_id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=False),
            sa.Column("team_role", sa.String(length=20), server_default="member", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.ForeignKeyConstraint(["team_id"], ["teams.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_team_members_team_id", "team_members", ["team_id"])
        op.create_index("ix_team_members_organization_id", "team_members", ["organization_id"])
        op.create_index("ix_team_members_user_id", "team_members", ["user_id"])

    if "folder_permissions" not in existing_tables:
        op.create_table(
            "folder_permissions",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("folder_id", sa.String(length=36), nullable=False),
            sa.Column("organization_id", sa.String(length=36), nullable=False),
            sa.Column("team_id", sa.String(length=36), nullable=True),
            sa.Column("shared_with_user_id", sa.String(length=36), nullable=True),
            sa.Column("access_level", sa.String(length=20), server_default="viewer", nullable=False),
            sa.Column("is_revoked", sa.Boolean(), server_default="false", nullable=False),
            sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.ForeignKeyConstraint(["folder_id"], ["folders.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["team_id"], ["teams.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["shared_with_user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_folder_permissions_folder_id", "folder_permissions", ["folder_id"])
        op.create_index("ix_folder_permissions_organization_id", "folder_permissions", ["organization_id"])
        op.create_index("ix_folder_permissions_team_id", "folder_permissions", ["team_id"])
        op.create_index("ix_folder_permissions_shared_with_user_id", "folder_permissions", ["shared_with_user_id"])

    if "file_permissions" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("file_permissions")}
        if "team_id" not in cols:
            op.add_column("file_permissions", sa.Column("team_id", sa.String(length=36), nullable=True))

        existing_indexes = {idx["name"] for idx in inspector.get_indexes("file_permissions")}
        if "ix_file_permissions_team_id" not in existing_indexes:
            op.create_index("ix_file_permissions_team_id", "file_permissions", ["team_id"])

        existing_fks = {tuple(fk.get("constrained_columns") or []) for fk in inspector.get_foreign_keys("file_permissions")}
        if ("team_id",) not in existing_fks:
            with op.batch_alter_table("file_permissions") as batch_op:
                batch_op.create_foreign_key(
                    "fk_file_permissions_team_id_teams",
                    "teams",
                    ["team_id"],
                    ["id"],
                    ondelete="CASCADE",
                )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "file_permissions" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("file_permissions")}
        if "team_id" in cols:
            existing_fks = [fk for fk in inspector.get_foreign_keys("file_permissions") if fk.get("constrained_columns") == ["team_id"]]
            existing_indexes = {idx["name"] for idx in inspector.get_indexes("file_permissions")}
            with op.batch_alter_table("file_permissions") as batch_op:
                for fk in existing_fks:
                    if fk.get("name"):
                        batch_op.drop_constraint(fk["name"], type_="foreignkey")
                if "ix_file_permissions_team_id" in existing_indexes:
                    batch_op.drop_index("ix_file_permissions_team_id")
                batch_op.drop_column("team_id")

    if "folder_permissions" in existing_tables:
        op.drop_table("folder_permissions")
    if "team_members" in existing_tables:
        op.drop_table("team_members")
    if "teams" in existing_tables:
        op.drop_table("teams")
