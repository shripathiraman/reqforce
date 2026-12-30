"""Record which agent, prompt and model wrote an answer of the chatbot.

Revision ID: 0006_chat_message_provenance
Revises: 0005_review_without_workflow
Create Date: 2026-12-30
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0006_chat_message_provenance"
down_revision: str | None = "0005_review_without_workflow"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS provenance jsonb")


def downgrade() -> None:
    op.execute("ALTER TABLE chat_messages DROP COLUMN provenance")
