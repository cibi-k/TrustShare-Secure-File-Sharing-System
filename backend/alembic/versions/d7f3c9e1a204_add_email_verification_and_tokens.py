"""add email verification fields, email tokens, and delivery logs

Revision ID: d7f3c9e1a204
Revises: c4e8a1b3d507
Create Date: 2026-12-15 10:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d7f3c9e1a204"
down_revision: Union[str, None] = "c4e8a1b3d507"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "email_verified",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            )
        )
        batch_op.add_column(
            sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(
            sa.Column(
                "email_notifications_enabled",
                sa.Boolean(),
                server_default=sa.true(),
                nullable=False,
            )
        )

    op.execute(
        "UPDATE users SET email_verified = true, email_verified_at = CURRENT_TIMESTAMP "
        "WHERE auth_provider IN ('google', 'both')"
    )

    op.create_table(
        "email_tokens",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("purpose", sa.String(length=32), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("target_email", sa.String(length=255), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_email_tokens_user_id", "email_tokens", ["user_id"], unique=False)
    op.create_index("ix_email_tokens_purpose", "email_tokens", ["purpose"], unique=False)
    op.create_index("ix_email_tokens_token_hash", "email_tokens", ["token_hash"], unique=True)

    op.create_table(
        "email_delivery_logs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("recipient_user_id", sa.String(length=36), nullable=True),
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column("email_type", sa.String(length=64), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("provider_message_id", sa.String(length=128), nullable=True),
        sa.Column("error_message", sa.String(length=500), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["recipient_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_email_delivery_logs_recipient_user_id",
        "email_delivery_logs",
        ["recipient_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_email_delivery_logs_recipient_email",
        "email_delivery_logs",
        ["recipient_email"],
        unique=False,
    )
    op.create_index(
        "ix_email_delivery_logs_email_type",
        "email_delivery_logs",
        ["email_type"],
        unique=False,
    )
    op.create_index(
        "ix_email_delivery_logs_status",
        "email_delivery_logs",
        ["status"],
        unique=False,
    )
    op.create_index(
        "ix_email_delivery_logs_created_at",
        "email_delivery_logs",
        ["created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_email_delivery_logs_created_at", table_name="email_delivery_logs")
    op.drop_index("ix_email_delivery_logs_status", table_name="email_delivery_logs")
    op.drop_index("ix_email_delivery_logs_email_type", table_name="email_delivery_logs")
    op.drop_index("ix_email_delivery_logs_recipient_email", table_name="email_delivery_logs")
    op.drop_index("ix_email_delivery_logs_recipient_user_id", table_name="email_delivery_logs")
    op.drop_table("email_delivery_logs")

    op.drop_index("ix_email_tokens_token_hash", table_name="email_tokens")
    op.drop_index("ix_email_tokens_purpose", table_name="email_tokens")
    op.drop_index("ix_email_tokens_user_id", table_name="email_tokens")
    op.drop_table("email_tokens")

    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_column("email_notifications_enabled")
        batch_op.drop_column("email_verified_at")
        batch_op.drop_column("email_verified")
