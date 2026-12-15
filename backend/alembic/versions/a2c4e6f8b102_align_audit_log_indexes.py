"""align audit_logs indexes with SQLAlchemy metadata

Revision ID: a2c4e6f8b102
Revises: 95093ae0fad3
Create Date: 2026-12-15 09:44:00.000000

"""
from typing import Sequence, Union

from alembic import op
from sqlalchemy import inspect


revision: str = "a2c4e6f8b102"
down_revision: Union[str, None] = "95093ae0fad3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_CANONICAL_INDEXES = (
    ("ix_audit_logs_action", "action"),
    ("ix_audit_logs_created_at", "created_at"),
    ("ix_audit_logs_resource", "resource"),
    ("ix_audit_logs_status", "status"),
    ("ix_audit_logs_user_id", "user_id"),
    ("ix_audit_logs_username", "username"),
)

_LEGACY_INDEXES = (
    "idx_audit_logs_action",
    "idx_audit_logs_created_at",
    "idx_audit_logs_status",
    "idx_audit_logs_user_id",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    existing = {idx["name"] for idx in inspector.get_indexes("audit_logs")}

    for name in _LEGACY_INDEXES:
        if name in existing:
            op.drop_index(name, table_name="audit_logs")

    for name, col in _CANONICAL_INDEXES:
        if name not in existing:
            op.create_index(name, "audit_logs", [col], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    existing = {idx["name"] for idx in inspector.get_indexes("audit_logs")}

    for name, col in (
        ("idx_audit_logs_action", "action"),
        ("idx_audit_logs_created_at", "created_at"),
        ("idx_audit_logs_status", "status"),
        ("idx_audit_logs_user_id", "user_id"),
    ):
        if name not in existing:
            op.create_index(name, "audit_logs", [col], unique=False)
