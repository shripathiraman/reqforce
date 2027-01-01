"""Cut the built-in rule set texts down to what their projects are about.

Each text carried its own task, its own answer format and an adjustment of -1 to +1, against the
scoring prompt that it is added to. A text that someone edited stays as it is.

Revision ID: 0011_rule_set_facts
Revises: 0010_last_sign_in
Create Date: 2027-01-01
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision: str = "0011_rule_set_facts"
down_revision: str | None = "0010_last_sign_in"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD: dict[str, str] = {
    seed["name"]: seed["llmPromptBase"]
    for seed in json.loads(
        (Path(__file__).parent.parent / "data" / "0003_builtin_templates.json").read_text("utf-8")
    )
}
NEW: dict[str, str] = {
    "Financial Services": (
        "These projects build financial services software.\n\n"
        "It has regulatory duties (GDPR, PCI-DSS, SOX) and must stay reliable: idempotent "
        "transactions, audit trails and disaster recovery.\n\n"
        "A complete story here covers the compliance clauses that apply, data protection, "
        "audit trails, what happens when a transaction fails, and measurable service levels."
    ),
    "Healthcare / HIPAA": (
        "These projects build healthcare software under HIPAA, and exchange data with HL7 and "
        "FHIR. It handles Protected Health Information (PHI).\n\n"
        "A story that touches patient data is expected to say who may access it by role, how "
        "PHI is encrypted, that every access is logged, and that only the minimum necessary "
        "data is shown."
    ),
    "Gaming": (
        "These projects build video games, judged on playability, performance and player "
        "experience.\n\n"
        "Technical limits are part of the requirement: target frame rate, input latency, "
        "physics accuracy, the platforms in scope and edge cases. Without them a story cannot "
        "be properly tested."
    ),
    "E-commerce": (
        "These projects build online shops: finding products, cart, checkout, payment, "
        "fulfilment and returns.\n\n"
        "Payment reliability, consistent stock and use on mobile phones matter most. A story "
        "that touches checkout or payment is expected to say what happens when it fails."
    ),
}

templates = sa.table(
    "scoring_templates",
    sa.column("llm_prompt_base", sa.Text),
    sa.column("version", sa.Integer),
)


def _replace(before: str, after: str) -> None:
    """In every rule set with exactly this text, so also in unedited copies of a built-in one."""
    op.get_bind().execute(
        sa.update(templates)
        .where(templates.c.llm_prompt_base == before)
        .values(llm_prompt_base=after, version=templates.c.version + 1)
    )


def upgrade() -> None:
    for name, text in NEW.items():
        _replace(OLD[name], text)


def downgrade() -> None:
    for name, text in NEW.items():
        _replace(text, OLD[name])
