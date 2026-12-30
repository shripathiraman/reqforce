"""Let a review exist without a workflow state, which only the legacy backend writes.

Revision ID: 0005_review_without_workflow
Revises: 0004_project_last_synced_at
Create Date: 2026-12-30
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0005_review_without_workflow"
down_revision: str | None = "0004_project_last_synced_at"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE hitl_reviews ALTER COLUMN workflow_state_id DROP NOT NULL")


def downgrade() -> None:
    # No workflow state has this ID, and nothing in the database checks it
    op.execute("UPDATE hitl_reviews SET workflow_state_id = id WHERE workflow_state_id IS NULL")
    op.execute("ALTER TABLE hitl_reviews ALTER COLUMN workflow_state_id SET NOT NULL")
