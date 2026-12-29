"""Add the five built-in scoring templates that are missing.

The legacy NestJS backend adds them at startup (`template-seed.service.ts`). A project's scoring
settings cannot be saved without a template. A built-in template that already exists is kept.

Revision ID: 0003_builtin_templates
Revises: 0002_create_schema
Create Date: 2026-12-29
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid5

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0003_builtin_templates"
down_revision: str | None = "0002_create_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Same owner as in the legacy backend: no real user owns a built-in template
SYSTEM_USER_ID = UUID("00000000-0000-0000-0000-000000000000")

# Parents come before their children in this file
SEEDS = json.loads(
    (Path(__file__).parent.parent / "data" / "0003_builtin_templates.json").read_text("utf-8")
)

templates = sa.table(
    "scoring_templates",
    sa.column("id", sa.Uuid),
    sa.column("name", sa.String),
    sa.column("description", sa.Text),
    sa.column("industry", sa.String),
    sa.column("tier", sa.String),
    sa.column("parent_template_id", sa.Uuid),
    sa.column("is_builtin", sa.Boolean),
    sa.column("rules", JSONB),
    sa.column("llm_prompt_base", sa.Text),
    sa.column("llm_instruction_tags", JSONB),
    sa.column("created_by", sa.Uuid),
)


def seed_id(name: str) -> UUID:
    """Fixed ID, so that a downgrade removes only what this revision added."""
    return uuid5(NAMESPACE_URL, f"reqforge:builtin-template:{name}")


def upgrade() -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(templates.c.name, templates.c.id).where(templates.c.is_builtin)
    )
    ids = {name: template_id for name, template_id in rows}
    for seed in SEEDS:
        if seed["name"] in ids:
            continue
        ids[seed["name"]] = seed_id(seed["name"])
        connection.execute(
            sa.insert(templates).values(
                id=ids[seed["name"]],
                name=seed["name"],
                description=seed["description"],
                industry=seed["industry"],
                tier=seed["tier"],
                parent_template_id=ids[seed["parentName"]] if seed["parentName"] else None,
                is_builtin=True,
                rules=seed["rules"],
                llm_prompt_base=seed["llmPromptBase"],
                llm_instruction_tags=seed["llmInstructionTags"],
                created_by=SYSTEM_USER_ID,
            )
        )


def downgrade() -> None:
    # A template that someone edited or uses stays
    op.get_bind().execute(
        sa.text(
            """
            DELETE FROM scoring_templates t
            WHERE t.id = ANY(:ids)
              AND t.updated_at = t.created_at
              AND NOT EXISTS (SELECT 1 FROM project_scoring_configs WHERE template_id = t.id)
              AND NOT EXISTS (
                SELECT 1 FROM scoring_templates child
                WHERE child.parent_template_id = t.id AND child.id <> ALL(:ids)
              )
            """
        ).bindparams(sa.bindparam("ids", [seed_id(s["name"]) for s in SEEDS], sa.ARRAY(sa.Uuid)))
    )
