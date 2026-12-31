"""Store sign-in sessions, so that the API can end them.

Revision ID: 0008_user_sessions
Revises: 0007_audit_enum_values
Create Date: 2026-12-31
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0008_user_sessions"
down_revision: str | None = "0007_audit_enum_values"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS user_sessions (
            id uuid PRIMARY KEY,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            started_at timestamptz NOT NULL,
            last_active_at timestamptz NOT NULL
        )
        """
    )
    op.execute("CREATE INDEX IF NOT EXISTS ix_user_sessions_user_id ON user_sessions (user_id)")


def downgrade() -> None:
    op.execute("DROP TABLE user_sessions")
