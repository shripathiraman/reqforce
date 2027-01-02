"""Let an export be a Gherkin feature file.

A downgrade removes the history of the feature files, because the old type cannot hold them.

Revision ID: 0014_gherkin_export
Revises: 0013_requirement_scores
Create Date: 2027-01-02
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0014_gherkin_export"
down_revision: str | None = "0013_requirement_scores"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TYPE export_jobs_format_enum ADD VALUE IF NOT EXISTS 'gherkin'")


def downgrade() -> None:
    op.execute("DELETE FROM export_jobs WHERE format = 'gherkin'")
    op.execute("ALTER TYPE export_jobs_format_enum RENAME TO export_jobs_format_old")
    op.execute("CREATE TYPE export_jobs_format_enum AS ENUM ('csv', 'excel', 'pdf', 'zephyr')")
    op.execute(
        "ALTER TABLE export_jobs ALTER COLUMN format TYPE export_jobs_format_enum"
        " USING format::text::export_jobs_format_enum"
    )
    op.execute("DROP TYPE export_jobs_format_old")
