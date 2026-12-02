"""
Idempotent, non-destructive migration utility from SQLite (`trustshare.db`) to PostgreSQL.

- Reads SQLite in read-only mode (never modifies or deletes `trustshare.db`).
- Creates all SQLAlchemy tables + Milestone 2 / storage columns in PostgreSQL.
- Handles self-referential folder hierarchies (`parent_id`) topologically.
- Skips rows whose primary key (or unique email/jti) already exists in PostgreSQL.
"""
import argparse
import os
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Type

from sqlalchemy import Boolean, DateTime, create_engine, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import Base, ensure_milestone2_schema
from app.models import AuditLog, File, FilePermission, Folder, RevokedToken, User


DEFAULT_SQLITE_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "trustshare.db")
)

MIGRATION_MODELS: List[Type[Base]] = [
    User,
    Folder,
    File,
    FilePermission,
    AuditLog,
    RevokedToken,
]


def _coerce_value(col, raw_val: Any) -> Any:
    if raw_val is None:
        return None
    if isinstance(col.type, Boolean):
        return bool(raw_val)
    if isinstance(col.type, DateTime) and isinstance(raw_val, str):
        # SQLite timestamps look like "2026-12-01 10:20:30.123456" or ISO8601
        return datetime.fromisoformat(raw_val.replace("Z", "+00:00"))
    return raw_val


def _topological_sort_folders(rows: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    remaining = list(rows)
    ordered: List[Dict[str, Any]] = []
    seen_ids = set()

    while remaining:
        progressed = False
        next_remaining = []
        for row in remaining:
            parent_id = row.get("parent_id")
            if not parent_id or parent_id in seen_ids:
                ordered.append(row)
                seen_ids.add(row["id"])
                progressed = True
            else:
                next_remaining.append(row)
        if not progressed:
            # Break any orphan parent cycle cleanly by appending remaining rows
            ordered.extend(next_remaining)
            break
        remaining = next_remaining

    return ordered


def migrate_sqlite_to_postgres(
    sqlite_path: str = DEFAULT_SQLITE_PATH,
    postgres_url: str = settings.DATABASE_URL,
) -> Dict[str, Dict[str, int]]:
    if not postgres_url.startswith("postgresql"):
        raise ValueError(
            f"Target DATABASE_URL must be PostgreSQL, got: {postgres_url}"
        )
    if not os.path.exists(sqlite_path):
        raise FileNotFoundError(f"Source SQLite database not found: {sqlite_path}")

    pg_engine = create_engine(postgres_url, pool_pre_ping=True)
    Base.metadata.create_all(bind=pg_engine)
    ensure_milestone2_schema(pg_engine)

    # Read SQLite without mutating it
    sqlite_uri = f"file:{sqlite_path}?mode=ro"
    sq_conn = sqlite3.connect(sqlite_uri, uri=True)
    sq_conn.row_factory = sqlite3.Row

    report: Dict[str, Dict[str, int]] = {}

    try:
        existing_sqlite_tables = {
            r[0]
            for r in sq_conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        with Session(pg_engine) as pg_session:
            for model in MIGRATION_MODELS:
                table_name = model.__tablename__
                if table_name not in existing_sqlite_tables:
                    report[table_name] = {"sqlite_rows": 0, "inserted": 0, "skipped": 0, "pg_total": 0}
                    continue

                raw_rows = [
                    dict(r)
                    for r in sq_conn.execute(f'SELECT * FROM "{table_name}"').fetchall()
                ]
                if model is Folder:
                    raw_rows = _topological_sort_folders(raw_rows)

                inserted = 0
                skipped = 0
                for raw in raw_rows:
                    pk_val = raw.get("id")
                    if pk_val and pg_session.get(model, pk_val) is not None:
                        skipped += 1
                        continue

                    if model is User and raw.get("email"):
                        existing_email = pg_session.execute(
                            select(User.id).where(User.email == raw["email"])
                        ).scalar_one_or_none()
                        if existing_email:
                            skipped += 1
                            continue

                    if model is RevokedToken and raw.get("jti"):
                        existing_jti = pg_session.execute(
                            select(RevokedToken.jti).where(RevokedToken.jti == raw["jti"])
                        ).scalar_one_or_none()
                        if existing_jti:
                            skipped += 1
                            continue

                    if model is FilePermission:
                        if raw.get("file_id") and pg_session.get(File, raw["file_id"]) is None:
                            skipped += 1
                            continue

                    kwargs: Dict[str, Any] = {}
                    for col in model.__table__.columns:
                        if col.name in raw:
                            kwargs[col.name] = _coerce_value(col, raw[col.name])
                        elif col.name == "storage_provider":
                            kwargs[col.name] = "local"
                        elif col.name == "is_encrypted":
                            kwargs[col.name] = False
                        elif col.name == "encryption_algorithm":
                            kwargs[col.name] = "NONE"

                    # Honor SET NULL semantics for SQLite rows recorded before FK cascade cleanup
                    if model is Folder and kwargs.get("parent_id"):
                        if pg_session.get(Folder, kwargs["parent_id"]) is None:
                            kwargs["parent_id"] = None
                    if model is File and kwargs.get("folder_id"):
                        if pg_session.get(Folder, kwargs["folder_id"]) is None:
                            kwargs["folder_id"] = None
                    if model is FilePermission:
                        if kwargs.get("shared_with_user_id") and pg_session.get(User, kwargs["shared_with_user_id"]) is None:
                            kwargs["shared_with_user_id"] = None
                        if kwargs.get("created_by_user_id") and pg_session.get(User, kwargs["created_by_user_id"]) is None:
                            kwargs["created_by_user_id"] = None
                    if model is AuditLog:
                        if kwargs.get("user_id") and pg_session.get(User, kwargs["user_id"]) is None:
                            kwargs["user_id"] = None
                        if kwargs.get("file_id") and pg_session.get(File, kwargs["file_id"]) is None:
                            orig_fid = kwargs["file_id"]
                            kwargs["file_id"] = None
                            note = f" [archived_file_id={orig_fid}]"
                            existing_details = kwargs.get("details") or ""
                            kwargs["details"] = (existing_details + note)[:500]

                    pg_session.add(model(**kwargs))
                    pg_session.flush()
                    inserted += 1

                pg_session.commit()
                pg_total = pg_session.query(model).count()
                report[table_name] = {
                    "sqlite_rows": len(raw_rows),
                    "inserted": inserted,
                    "skipped": skipped,
                    "pg_total": pg_total,
                }
    finally:
        sq_conn.close()
        pg_engine.dispose()

    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Migrate TrustShare SQLite data into PostgreSQL.")
    parser.add_argument("--sqlite", default=DEFAULT_SQLITE_PATH, help="Path to SQLite trustshare.db")
    parser.add_argument("--postgres-url", default=settings.DATABASE_URL, help="Target PostgreSQL SQLAlchemy URL")
    args = parser.parse_args()

    summary = migrate_sqlite_to_postgres(args.sqlite, args.postgres_url)
    print("SQLite -> PostgreSQL migration complete:")
    for table_name, counts in summary.items():
        print(
            f"  {table_name:18s} sqlite={counts['sqlite_rows']} "
            f"inserted={counts['inserted']} skipped={counts['skipped']} pg_total={counts['pg_total']}"
        )


if __name__ == "__main__":
    main()
