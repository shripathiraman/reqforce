"""Record when each Jira project was last synced, so that polling asks only for newer changes.

Revision ID: 0004_project_last_synced_at
Revises: 0003_builtin_templates
Create Date: 2026-12-30
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0004_project_last_synced_at"
down_revision: str | None = "0003_builtin_templates"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE jira_projects ADD COLUMN IF NOT EXISTS last_synced_at timestamptz")


def downgrade() -> None:
    op.execute("ALTER TABLE jira_projects DROP COLUMN last_synced_at")
