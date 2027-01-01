"""Keep every requirement score with what it was based on.

Scores from before have no record of that, so they are not copied. A downgrade deletes the history.

Revision ID: 0013_requirement_scores
Revises: 0012_limit_words
Create Date: 2027-01-01
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0013_requirement_scores"
down_revision: str | None = "0012_limit_words"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "requirement_scores",
        sa.Column("id", sa.Uuid, primary_key=True, server_default=sa.text("uuid_generate_v4()")),
        sa.Column(
            "ticket_id",
            sa.Uuid,
            sa.ForeignKey("jira_tickets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("score", sa.SmallInteger, nullable=False),
        sa.Column("evaluation", JSONB, nullable=False),
        sa.Column("scored_with", JSONB, nullable=False),
        sa.Column("scored_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_requirement_scores_ticket_id", "requirement_scores", ["ticket_id"])


def downgrade() -> None:
    op.drop_table("requirement_scores")
