"""Baseline migration matching existing TypeORM PostgreSQL 16 schema (25 tables, 25 enums).

Existing databases created by TypeORM should be stamped at this revision:
    alembic stamp 0001_baseline

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-27
"""
from __future__ import annotations

from collections.abc import Sequence

revision: str = "0001_baseline"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Existing PostgreSQL schema is already managed with 25 tables, 25 enums, and RLS policies.
    # Subsequent schema changes will be generated incrementally via `alembic revision --autogenerate`.
    pass


def downgrade() -> None:
    pass
