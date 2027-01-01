"""Give the limit check of the company standard the words "minimum" and "maximum".

A word of up to 3 letters now has to be the whole word, so "min" and "max" no longer find them.
A check that someone edited stays as it is.

Revision ID: 0012_limit_words
Revises: 0011_rule_set_facts
Create Date: 2027-01-01
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0012_limit_words"
down_revision: str | None = "0011_rule_set_facts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _check(words: str) -> dict[str, Any]:
    """The limit check as `0009` wrote it, with these words."""
    return {
        "id": "rule-generic-constraints-defined",
        "name": "Names a limit, such as speed or security",
        "conditions": [
            {"field": "constraints", "operator": "contains", "value": word}
            for word in words.split()
        ],
        "logicJoin": "OR",
    }


OLD_WORDS = "performance security scalability compliance sla timeout max min limit must only within"
OLD = _check(OLD_WORDS)
NEW = _check(f"{OLD_WORDS} minimum maximum")

templates = sa.table(
    "scoring_templates",
    sa.column("id", sa.Uuid),
    sa.column("is_standard", sa.Boolean),
    sa.column("rules", JSONB),
    sa.column("version", sa.Integer),
)


def _replace(before: dict[str, Any], after: dict[str, Any]) -> None:
    connection = op.get_bind()
    found = connection.execute(
        sa.select(templates.c.id, templates.c.rules).where(templates.c.is_standard)
    ).first()
    if found is None:
        return
    # Other keys, such as `enabled` or `mustHave`, are the person's and stay
    rules = [
        {**rule, "conditions": after["conditions"]}
        if {key: rule.get(key) for key in before} == before
        else rule
        for rule in found.rules
    ]
    if rules != found.rules:
        connection.execute(
            sa.update(templates)
            .where(templates.c.id == found.id)
            .values(rules=rules, version=templates.c.version + 1)
        )


def upgrade() -> None:
    _replace(OLD, NEW)


def downgrade() -> None:
    _replace(NEW, OLD)
