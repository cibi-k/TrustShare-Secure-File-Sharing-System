"""add google oauth fields to users

Revision ID: c4e8a1b3d507
Revises: a2c4e6f8b102
Create Date: 2026-12-15 10:14:30.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4e8a1b3d507"
down_revision: Union[str, None] = "a2c4e6f8b102"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.alter_column(
            "hashed_password",
            existing_type=sa.String(length=255),
            nullable=True,
        )
        batch_op.add_column(sa.Column("google_sub", sa.String(length=255), nullable=True))
        batch_op.add_column(
            sa.Column(
                "auth_provider",
                sa.String(length=20),
                server_default="local",
                nullable=False,
            )
        )
        batch_op.create_index("ix_users_google_sub", ["google_sub"], unique=True)


def downgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_index("ix_users_google_sub")
        batch_op.drop_column("auth_provider")
        batch_op.drop_column("google_sub")
        # Preserve nullable on hashed_password during safe rollback so Google-created rows do not break downgrade
