"""Baseline migration matching existing TypeORM PostgreSQL 16 schema (25 tables, 25 enums).

It changes nothing. Revision 0002 creates the tables when they are missing, so run
`alembic upgrade head` on every database, new or existing.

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
    pass


def downgrade() -> None:
    pass
