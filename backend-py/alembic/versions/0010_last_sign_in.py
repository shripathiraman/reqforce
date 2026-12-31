"""Remember when a person signed in last.

Revision ID: 0010_last_sign_in
Revises: 0009_company_standard
Create Date: 2026-12-31
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0010_last_sign_in"
down_revision: str | None = "0009_company_standard"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN last_signed_in_at timestamptz")
    # The audit log has the earlier ones, in UTC
    op.execute(
        """
        UPDATE users SET last_signed_in_at = earlier.signed_in_at AT TIME ZONE 'UTC'
        FROM (
            SELECT user_id, max(created_at) AS signed_in_at
            FROM audit_logs
            WHERE action_type = 'login' AND after_snapshot ->> 'outcome' = 'success'
            GROUP BY user_id
        ) AS earlier
        WHERE earlier.user_id = users.id
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP COLUMN last_signed_in_at")
