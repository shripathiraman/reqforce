"""Store cache-write input and audio token counts on token_usage.

Revision ID: 0015_token_usage_breakdown
Revises: 0014_gherkin_export
Create Date: 2027-01-02
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015_token_usage_breakdown"
down_revision: str | None = "0014_gherkin_export"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "token_usage",
        sa.Column(
            "cache_write_input_tokens",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )
    op.add_column(
        "token_usage",
        sa.Column(
            "input_audio_tokens",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )
    op.add_column(
        "token_usage",
        sa.Column(
            "output_audio_tokens",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )


def downgrade() -> None:
    op.drop_column("token_usage", "output_audio_tokens")
    op.drop_column("token_usage", "input_audio_tokens")
    op.drop_column("token_usage", "cache_write_input_tokens")
