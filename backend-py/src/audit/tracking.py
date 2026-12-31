"""Records what a signed-in person changes, in the same transaction as the change.

The session does this for the tables in RULES, so that a new endpoint cannot forget it. Changes
by the worker have no person and are not recorded. The rules are in docs/specs/audit-log.md.
"""

from __future__ import annotations

import hashlib
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from pydantic_core import to_jsonable_python
from sqlalchemy import event, inspect
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, UOWTransaction

from src.audit.models import AuditActionType as Action
from src.audit.models import AuditEntityType as Entity
from src.audit.models import AuditLog

ACTOR = "audit_actor"
ACTION = "audit_action"
SECRET = re.compile(r"api_?key|token|secret|password", re.IGNORECASE)
MASK = "********"

Snapshot = dict[str, Any]


@dataclass(frozen=True)
class Actor:
    user_id: UUID
    name: str
    role: str
    ip_address: str | None
    user_agent: str | None


@dataclass(frozen=True)
class Rule:
    entity: Entity
    created: Action | None
    # From the columns that changed
    changed: Callable[[Snapshot], Action]
    deleted: Action
    ignored: frozenset[str] = frozenset()
    # Only these columns, if there are any
    only: frozenset[str] = frozenset()
    entity_id: Callable[[Snapshot], str] = field(default=lambda row: str(row["id"]))


def _always(action: Action) -> Callable[[Snapshot], Action]:
    return lambda _after: action


def _user_action(after: Snapshot) -> Action:
    return Action.PASSWORD_CHANGED if "password_hash" in after else Action.USER_UPDATE


def _test_case_action(after: Snapshot) -> Action:
    actions = {"approved": Action.APPROVE, "rejected": Action.REJECT}
    return actions.get(after.get("status", ""), Action.EDIT)


def _ticket_action(after: Snapshot) -> Action:
    actions = {"ready_for_parsing": Action.PARSE, "generation_queued": Action.GENERATE}
    return actions.get(after.get("status", ""), Action.EDIT)


def _config(entity_id: Callable[[Snapshot], str], ignored: frozenset[str] = frozenset()) -> Rule:
    change = Action.CONFIG_CHANGE
    return Rule(Entity.CONFIGURATION, change, _always(change), change, ignored, entity_id=entity_id)


SETTINGS = {
    "llm_config": "LLM Orchestration",
    "budget_config": "Budget",
    "feature_flags": "Feature Flags",
    "jira_workspace_config": "Workspace Setting",
    "branding": "Branding",
    "score_limits": "Score Limits",
}
RULES = {
    "users": Rule(
        Entity.USER,
        Action.USER_CREATE,
        _user_action,
        Action.USER_UPDATE,
        ignored=frozenset({"refresh_token", "last_signed_in_at"}),
    ),
    "tenants": _config(lambda row: f"tenant:{row['id']}"),
    "app_configs": _config(
        lambda row: str(SETTINGS.get(row["key"], row["key"])), frozenset({"updated_by", "description"})
    ),
    "jira_projects": _config(
        lambda row: f"jira_project:{row['project_key']}", frozenset({"last_synced_at"})
    ),
    "project_members": _config(lambda row: f"jira_project:{row['project_key']}"),
    "scoring_templates": Rule(
        Entity.TEMPLATE,
        Action.TEMPLATE_CREATE,
        _always(Action.TEMPLATE_UPDATE),
        Action.TEMPLATE_DELETE,
    ),
    "project_scoring_configs": Rule(
        Entity.SCORING_CONFIG,
        Action.SCORING_CONFIG_UPDATE,
        _always(Action.SCORING_CONFIG_UPDATE),
        Action.DELETE,
    ),
    "test_cases": Rule(
        Entity.TEST_CASE,
        Action.NEW,
        _test_case_action,
        Action.DELETE,
        ignored=frozenset({"approved_at", "approved_by"}),
    ),
    "jira_tickets": Rule(
        Entity.JIRA_TICKET,
        # A download, which is recorded as one entry
        None,
        _ticket_action,
        Action.DELETE,
        only=frozenset(
            {
                "status",
                "summary",
                "description",
                "module",
                "acceptance_criteria",
                "requirement_score",
            }
        ),
    ),
    "export_jobs": Rule(
        Entity.EXPORT,
        Action.EXPORT,
        _always(Action.EDIT),
        Action.DELETE,
        ignored=frozenset({"file_path"}),
    ),
}
# The entry has its own time, and the tenant never changes
NOISE = frozenset({"created_at", "updated_at", "tenant_id"})


def hide_secrets(value: Any, before: Any = None, name: str = "") -> Any:
    """Replaces keys, tokens and passwords. Says which ones differ from `before`.

    A picture becomes a fingerprint, because it is too big for the log.
    """
    if isinstance(value, dict):
        old = before if isinstance(before, dict) else {}
        return {key: hide_secrets(item, old.get(key), str(key)) for key, item in value.items()}
    if isinstance(value, list):
        return [hide_secrets(item) for item in value]
    if value and isinstance(value, str) and SECRET.search(name):
        return MASK if value == before else f"{MASK} (new)"
    if isinstance(value, str) and value.startswith("data:image/"):
        return f"[image {hashlib.sha256(value.encode()).hexdigest()[:8]}]"
    return value


def track(db: AsyncSession, actor: Actor) -> None:
    """From now on, record what this session changes as the work of `actor`."""
    db.sync_session.info[ACTOR] = actor


def pause(db: AsyncSession) -> None:
    """Stop, because the caller records the whole request with one entry of its own."""
    db.sync_session.info[ACTION] = None


def name_action(db: AsyncSession, action: Action) -> None:
    """The changes that follow in this request are, for example, a regeneration."""
    db.sync_session.info[ACTION] = action


def record(
    db: AsyncSession,
    action: Action,
    entity: Entity,
    entity_id: str,
    *,
    before: Snapshot | None = None,
    after: Snapshot | None = None,
) -> None:
    """For what the session cannot see, such as a bulk statement. The caller commits."""
    _add(db.sync_session, action, entity, entity_id, before, after)


def _add(
    session: Session,
    action: Action,
    entity: Entity,
    entity_id: str,
    before: Snapshot | None,
    after: Snapshot | None,
) -> None:
    actor: Actor | None = session.info.get(ACTOR)
    if actor is None:
        return
    plain_before = to_jsonable_python(before)
    session.add(
        AuditLog(
            user_id=actor.user_id,
            user_name=actor.name,
            user_role=actor.role,
            action_type=action,
            entity_type=entity,
            entity_id=entity_id,
            before_snapshot=hide_secrets(plain_before, plain_before),
            after_snapshot=hide_secrets(to_jsonable_python(after), plain_before),
            ip_address=actor.ip_address,
            user_agent=actor.user_agent,
        )
    )


def _shown(rule: Rule, column: str) -> bool:
    return column not in NOISE | rule.ignored and (not rule.only or column in rule.only)


def _changes(row: object, rule: Rule) -> tuple[Snapshot, Snapshot]:
    before, after = {}, {}
    for attribute in inspect(row).mapper.column_attrs:
        history = inspect(row).attrs[attribute.key].history
        if _shown(rule, attribute.key) and history.has_changes() and history.added:
            before[attribute.key] = history.deleted[0] if history.deleted else None
            after[attribute.key] = history.added[0]
    return before, after


def _loaded(row: object) -> Snapshot:
    """Without reading what is not loaded, which would need the database."""
    names = {attribute.key for attribute in inspect(row).mapper.column_attrs}
    return {key: value for key, value in inspect(row).dict.items() if key in names}


@event.listens_for(Session, "after_flush")
def _record_changes(session: Session, _context: UOWTransaction) -> None:
    named = session.info.get(ACTION, False)
    if session.info.get(ACTOR) is None or named is None:
        return
    for rows, kind in ((session.new, "new"), (session.dirty, "dirty"), (session.deleted, "gone")):
        for row in list(rows):
            rule = RULES.get(str(getattr(row, "__tablename__", "")))
            if rule is None:
                continue
            values = _loaded(row)
            before: Snapshot | None
            after: Snapshot | None
            visible = {k: v for k, v in values.items() if _shown(rule, k) and v is not None}
            if kind == "new":
                if rule.created is None:
                    continue
                action, before, after = rule.created, None, visible
            elif kind == "gone":
                action, before, after = rule.deleted, visible, None
            else:
                before, after = _changes(row, rule)
                if not after:
                    continue
                action = rule.changed(to_jsonable_python(after))
            _add(session, named or action, rule.entity, rule.entity_id(values), before, after)
