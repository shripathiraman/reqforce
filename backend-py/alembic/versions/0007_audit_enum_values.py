"""Bring the audit table of an early NestJS version (before 2026-05-14) up to date.

Each change now writes an audit entry in its own transaction, so an action that the table does not
know, or an entity id that is not a UUID, would make the change itself fail. A database that these migrations created has all of them already.

Revision ID: 0007_audit_enum_values
Revises: 0006_chat_message_provenance
Create Date: 2026-12-30
"""

from __future__ import annotations

from collections.abc import Sequence

from alembic import op

revision: str = "0007_audit_enum_values"
down_revision: str | None = "0006_chat_message_provenance"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ACTIONS = (
    "new",
    "parse",
    "generate",
    "regenerate",
    "approve",
    "reject",
    "edit",
    "delete",
    "export",
    "config_change",
    "user_create",
    "user_update",
    "password_changed",
    "template_create",
    "template_update",
    "template_delete",
    "scoring_config_update",
    "scoring_config_rollback",
)
ENTITIES = (
    "test_case",
    "jira_ticket",
    "configuration",
    "user",
    "export",
    "template",
    "scoring_config",
)


def upgrade() -> None:
    for value in ACTIONS:
        op.execute(f"ALTER TYPE audit_logs_action_type_enum ADD VALUE IF NOT EXISTS '{value}'")
    for value in ENTITIES:
        op.execute(f"ALTER TYPE audit_logs_entity_type_enum ADD VALUE IF NOT EXISTS '{value}'")
    op.execute("ALTER TABLE audit_logs ALTER COLUMN entity_id TYPE varchar(255)")


def downgrade() -> None:
    """Nothing. PostgreSQL cannot remove a value, and older code does not mind an unused one."""
