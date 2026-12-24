"""add four-role account categories, organizations, memberships, and invitation scopes

Revision ID: e8a4b2c9d103
Revises: d7f3c9e1a204
Create Date: 2026-12-23 13:37:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e8a4b2c9d103"
down_revision: Union[str, None] = "d7f3c9e1a204"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "account_type",
                sa.String(length=32),
                server_default="individual",
                nullable=False,
            )
        )
    op.create_index("ix_users_account_type", "users", ["account_type"], unique=False)

    # Non-destructive backfill mapping existing Admin | User | Guest roles into canonical account_type values
    op.execute(
        "UPDATE users SET account_type = CASE "
        "WHEN lower(role) = 'admin' THEN 'admin' "
        "WHEN lower(role) = 'organization' THEN 'organization' "
        "WHEN lower(role) IN ('guest', 'external') THEN 'external' "
        "ELSE 'individual' END"
    )

    op.create_table(
        "organizations",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("slug", sa.String(length=160), nullable=False),
        sa.Column("business_email", sa.String(length=255), nullable=False),
        sa.Column("owner_user_id", sa.String(length=36), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=True),
        sa.Column(
            "storage_quota_bytes",
            sa.BigInteger(),
            server_default="5368709120",
            nullable=False,
        ),
        sa.Column("storage_used_bytes", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["owner_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_organizations_slug", "organizations", ["slug"], unique=True)
    op.create_index("ix_organizations_business_email", "organizations", ["business_email"], unique=False)
    op.create_index("ix_organizations_owner_user_id", "organizations", ["owner_user_id"], unique=False)

    op.create_table(
        "organization_members",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("invited_email", sa.String(length=255), nullable=False),
        sa.Column("member_role", sa.String(length=20), server_default="member", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="pending", nullable=False),
        sa.Column("invite_token_hash", sa.String(length=64), nullable=True),
        sa.Column("invited_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["invited_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_organization_members_organization_id", "organization_members", ["organization_id"], unique=False)
    op.create_index("ix_organization_members_user_id", "organization_members", ["user_id"], unique=False)
    op.create_index("ix_organization_members_invited_email", "organization_members", ["invited_email"], unique=False)
    op.create_index("ix_organization_members_invite_token_hash", "organization_members", ["invite_token_hash"], unique=True)

    with op.batch_alter_table("files", schema=None) as batch_op:
        batch_op.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_files_organization_id",
            "organizations",
            ["organization_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_files_organization_id", "files", ["organization_id"], unique=False)

    with op.batch_alter_table("folders", schema=None) as batch_op:
        batch_op.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_folders_organization_id",
            "organizations",
            ["organization_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_folders_organization_id", "folders", ["organization_id"], unique=False)

    with op.batch_alter_table("audit_logs", schema=None) as batch_op:
        batch_op.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_audit_logs_organization_id",
            "organizations",
            ["organization_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_audit_logs_organization_id", "audit_logs", ["organization_id"], unique=False)

    with op.batch_alter_table("file_permissions", schema=None) as batch_op:
        batch_op.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch_op.add_column(
            sa.Column("share_scope", sa.String(length=20), server_default="external", nullable=False)
        )
        batch_op.add_column(
            sa.Column("invitation_status", sa.String(length=20), server_default="pending", nullable=False)
        )
        batch_op.create_foreign_key(
            "fk_file_permissions_organization_id",
            "organizations",
            ["organization_id"],
            ["id"],
            ondelete="SET NULL",
        )
    op.create_index("ix_file_permissions_organization_id", "file_permissions", ["organization_id"], unique=False)

    # Mark pre-existing active recipient shares as accepted so existing flows stay seamless
    op.execute(
        "UPDATE file_permissions SET invitation_status = CASE "
        "WHEN is_revoked THEN 'revoked' ELSE 'accepted' END"
    )


def downgrade() -> None:
    op.drop_index("ix_file_permissions_organization_id", table_name="file_permissions")
    with op.batch_alter_table("file_permissions", schema=None) as batch_op:
        batch_op.drop_constraint("fk_file_permissions_organization_id", type_="foreignkey")
        batch_op.drop_column("invitation_status")
        batch_op.drop_column("share_scope")
        batch_op.drop_column("organization_id")

    op.drop_index("ix_audit_logs_organization_id", table_name="audit_logs")
    with op.batch_alter_table("audit_logs", schema=None) as batch_op:
        batch_op.drop_constraint("fk_audit_logs_organization_id", type_="foreignkey")
        batch_op.drop_column("organization_id")

    op.drop_index("ix_folders_organization_id", table_name="folders")
    with op.batch_alter_table("folders", schema=None) as batch_op:
        batch_op.drop_constraint("fk_folders_organization_id", type_="foreignkey")
        batch_op.drop_column("organization_id")

    op.drop_index("ix_files_organization_id", table_name="files")
    with op.batch_alter_table("files", schema=None) as batch_op:
        batch_op.drop_constraint("fk_files_organization_id", type_="foreignkey")
        batch_op.drop_column("organization_id")

    op.drop_index("ix_organization_members_invite_token_hash", table_name="organization_members")
    op.drop_index("ix_organization_members_invited_email", table_name="organization_members")
    op.drop_index("ix_organization_members_user_id", table_name="organization_members")
    op.drop_index("ix_organization_members_organization_id", table_name="organization_members")
    op.drop_table("organization_members")

    op.drop_index("ix_organizations_owner_user_id", table_name="organizations")
    op.drop_index("ix_organizations_business_email", table_name="organizations")
    op.drop_index("ix_organizations_slug", table_name="organizations")
    op.drop_table("organizations")

    op.drop_index("ix_users_account_type", table_name="users")
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("account_type")
