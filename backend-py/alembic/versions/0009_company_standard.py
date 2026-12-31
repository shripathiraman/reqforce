"""Make the general template the company standard, with checks in plain words.

A project without a scoring config was scored with rules in the code. It now follows the company
standard, so the checks of the standard learn the words that those rules knew. They only accept
more than before. A check that someone edited stays as it is.

Revision ID: 0009_company_standard
Revises: 0008_user_sessions
Create Date: 2026-12-31
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path
from typing import Any
from uuid import UUID

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0009_company_standard"
down_revision: str | None = "0008_user_sessions"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_NAME, NEW_NAME = "Generic Base", "Company standard"
NEW_DESCRIPTION = "Every project gets these checks."
SEED: dict[str, Any] = json.loads(
    (Path(__file__).parent.parent / "data" / "0003_builtin_templates.json").read_text("utf-8")
)[0]
BENEFIT = "% reduce increase save improve faster unblock seconds minutes hours"
WRONG = "should not|must not|cannot|error|invalid|incorrect|wrong|fail|reject|denied"
LIMIT = "performance security scalability compliance sla timeout max min limit must only within"
# Name, and the words of which one is enough
PLAIN: dict[str, tuple[str, list[str]]] = {
    "rule-generic-user-story-format": ("Says who it is for", []),
    "rule-generic-so-that-present": ("Says why they want it", []),
    "rule-generic-business-value-quantified": ("Benefit can be measured", BENEFIT.split()),
    "rule-generic-ac-minimum": ("Has acceptance criteria", []),
    "rule-generic-ac-sufficient": ("Has at least 3 acceptance criteria", []),
    "rule-generic-negative-scenario": (
        "Covers what happens when something goes wrong",
        WRONG.split("|"),
    ),
    "rule-generic-constraints-defined": (
        "Names a limit, such as speed or security",
        LIMIT.split(),
    ),
}

templates = sa.table(
    "scoring_templates",
    sa.column("id", sa.Uuid),
    sa.column("name", sa.String),
    sa.column("description", sa.Text),
    sa.column("is_builtin", sa.Boolean),
    sa.column("is_standard", sa.Boolean),
    sa.column("rules", JSONB),
    sa.column("llm_prompt_base", sa.Text),
    sa.column("llm_instruction_tags", JSONB),
    sa.column("created_by", sa.Uuid),
    sa.column("created_at", sa.DateTime),
)


def in_plain_words(rule: dict[str, Any]) -> dict[str, Any]:
    name, words = PLAIN[rule["id"]]
    if rule["condition"]["field"] == "title":
        # A Jira title is short, so the user story is often in the description
        conditions = [{**rule["condition"], "field": f} for f in ("title", "description")]
    elif words:
        conditions = [{**rule["condition"], "value": word} for word in words]
    else:
        return {**rule, "name": name}
    return {
        **{key: value for key, value in rule.items() if key != "condition"},
        "name": name,
        "conditions": conditions,
        "logicJoin": "OR",
    }


SEEDED: dict[str, dict[str, Any]] = {rule["id"]: rule for rule in SEED["rules"]}
# In the order of PLAIN, so that the two checks of the user story are together
RENAMED = [in_plain_words(SEEDED[key]) for key in PLAIN]


def upgrade() -> None:
    op.add_column(
        "scoring_templates",
        sa.Column("is_standard", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    op.create_index(
        "ux_scoring_templates_standard",
        "scoring_templates",
        ["is_standard"],
        unique=True,
        postgresql_where=sa.text("is_standard"),
    )
    connection = op.get_bind()
    found = connection.execute(
        sa.select(templates.c.id, templates.c.rules)
        .where(templates.c.is_builtin, templates.c.name == OLD_NAME)
        .order_by(templates.c.created_at)
        .limit(1)
    ).first()
    if found is None:
        connection.execute(
            sa.insert(templates).values(
                name=NEW_NAME,
                description=NEW_DESCRIPTION,
                is_builtin=True,
                is_standard=True,
                rules=RENAMED,
                llm_prompt_base=SEED["llmPromptBase"],
                llm_instruction_tags=SEED["llmInstructionTags"],
                created_by=UUID(int=0),
            )
        )
        return
    rules = found.rules
    if rules == SEED["rules"]:
        rules = RENAMED
    else:
        rules = [in_plain_words(r) if r == SEEDED.get(r.get("id")) else r for r in rules]
    connection.execute(
        sa.update(templates)
        .where(templates.c.id == found.id)
        .values(name=NEW_NAME, description=NEW_DESCRIPTION, is_standard=True, rules=rules)
    )


def downgrade() -> None:
    connection = op.get_bind()
    seeded = {rule["id"]: rule for rule in RENAMED}
    for row in connection.execute(
        sa.select(templates.c.id, templates.c.rules, templates.c.is_standard)
    ).all():
        # The older code needs points on every rule
        rules = [
            SEEDED[rule["id"]] if rule == seeded.get(rule.get("id")) else {"points": 1, **rule}
            for rule in row.rules
        ]
        if row.is_standard and rules == [SEEDED[key] for key in PLAIN]:
            rules = SEED["rules"]
        names = {"name": OLD_NAME, "description": SEED["description"]} if row.is_standard else {}
        connection.execute(
            sa.update(templates).where(templates.c.id == row.id).values(rules=rules, **names)
        )
    op.drop_index("ux_scoring_templates_standard", "scoring_templates")
    op.drop_column("scoring_templates", "is_standard")
