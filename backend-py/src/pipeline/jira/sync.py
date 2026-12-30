"""Download tickets from Jira. Behaviour: docs/specs/jira-ticket-sync.md."""

from __future__ import annotations

import json
import math
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import httpx
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import BadRequestError, NotFoundError
from src.pipeline.jira.client import (
    JiraError,
    check_project_is_visible,
    fetch_issues,
    field_text,
    quote,
    search_issues,
)
from src.pipeline.jira.models import JiraProject, JiraTicket, JiraTicketStatus
from src.pipeline.jira.schemas import SyncError, SyncResult
from src.pipeline.lifecycle import assign, restart
from src.platform.settings.service import get_jira_workspace_credentials
from src.workspace.hitl.reviews import end_obsolete_reviews

# The IDs that Jira Cloud gives these two fields on most sites
STORY_POINTS = "customfield_10016"
SPRINT = "customfield_10020"
BASE_FIELDS = [
    "summary",
    "description",
    "status",
    "priority",
    "issuetype",
    "assignee",
    "reporter",
    "labels",
    "components",
    "comment",
    "updated",
    STORY_POINTS,
    SPRINT,
]
# Asked again on each poll, so that a ticket saved during the last one is not missed
OVERLAP_MINUTES = 2
# Only Jira sets these, so a difference always means that Jira changed
JIRA_OWNED = ("issue_type", "reporter", "story_points", "custom_fields")

async def require_jira_credentials(db: AsyncSession) -> dict[str, str]:
    credentials = await get_jira_workspace_credentials(db)
    if not credentials:
        raise BadRequestError(
            "No Jira workspace credentials configured. Set up a service account in Workspace Settings first."
        )
    return credentials


def project_jql(project: JiraProject, since: datetime | None = None) -> str:
    jql = f"project = {quote(project.project_key)}"
    if since:
        # Relative, because Jira reads an absolute time in the account's own time zone
        minutes = math.ceil((datetime.now(UTC) - since).total_seconds() / 60) + OVERLAP_MINUTES
        jql += f' AND updated >= "-{minutes}m"'
    for field, allowed in (
        ("issuetype", project.allowed_issue_types),
        ("status", project.trigger_statuses),
    ):
        if allowed:
            jql += f" AND {field} IN ({','.join(quote(str(name)) for name in allowed)})"
    return f"{jql} ORDER BY updated DESC"


def _passes_filters(project: JiraProject, fields: dict[str, Any]) -> bool:
    """The filters of `project_jql`, for a ticket that was not found by a search."""
    return all(
        not allowed or (_name(fields.get(field)) or "").lower() in {str(a).lower() for a in allowed}
        for field, allowed in (
            ("issuetype", project.allowed_issue_types),
            ("status", project.trigger_statuses),
        )
    )


def _mapped_fields(project: JiraProject) -> dict[str, str]:
    """Jira field ID by the ReqForce column it is mapped to."""
    assignments = [a for a in project.fields_to_extract if isinstance(a, dict)]
    return {a["mapTo"]: a["id"] for a in assignments if a.get("mapTo") and a.get("id")}


def _wanted_fields(project: JiraProject) -> list[str]:
    chosen = [a["id"] for a in project.fields_to_extract if isinstance(a, dict) and a.get("id")]
    return list(dict.fromkeys([*BASE_FIELDS, *("comment" if i == "comments" else i for i in chosen)]))


def _name(value: Any) -> str | None:
    """Name of a status, priority, person or component."""
    if not isinstance(value, dict):
        return None
    return value.get("displayName") or value.get("name") or value.get("emailAddress")


def _number(value: Any) -> float | None:
    try:
        return float(field_text(value))
    except ValueError:
        return None


def _metadata(fields: dict[str, Any]) -> dict[str, Any]:
    return {
        "jira_status": _name(fields.get("status")),
        "priority": _name(fields.get("priority")),
        "assignee": _name(fields.get("assignee")),
        "labels": fields.get("labels") or [],
    }


def _content(fields: dict[str, Any], mapped: dict[str, str]) -> dict[str, Any]:
    description = fields.get("description")
    if isinstance(description, dict):
        # The web app renders Atlassian Document Format from this JSON
        description = json.dumps(description, ensure_ascii=False, separators=(",", ":"))
    criteria = fields.get(mapped.get("acceptanceCriteria", ""))
    items = criteria if isinstance(criteria, list) else [criteria]
    module = fields.get(mapped.get("module", "")) or fields.get("components")
    first_module = module[0] if isinstance(module, list) and module else module
    sprint = fields.get(mapped.get("sprint", SPRINT))
    return {
        "summary": fields.get("summary") or "",
        "description": description,
        "issue_type": _name(fields.get("issuetype")),
        "reporter": _name(fields.get("reporter")),
        "story_points": _number(fields.get(mapped.get("storyPoints", STORY_POINTS))),
        "module": field_text(first_module) or None,
        "acceptance_criteria": [text for text in map(field_text, items) if text] or None,
        "custom_fields": {"sprint": sprint} if sprint else None,
    }


def _content_changed(ticket: JiraTicket, fields: dict[str, Any], mapped: dict[str, str]) -> bool:
    previous = (ticket.raw_content or {}).get("fields") or {}
    compared = ["summary", "description"]
    if "acceptanceCriteria" in mapped:
        compared.append(mapped["acceptanceCriteria"])
    return any((previous.get(f) or None) != (fields.get(f) or None) for f in compared)


def _update(
    ticket: JiraTicket, issue: dict[str, Any], project: JiraProject, mapped: dict[str, str]
) -> bool:
    """Apply what Jira sent. False when nothing changed."""
    fields = issue["fields"]
    now = datetime.now(UTC)
    content_changed = _content_changed(ticket, fields, mapped)
    content = _content(fields, mapped)
    metadata = {**_metadata(fields), **{column: content[column] for column in JIRA_OWNED}}
    # People and the parser can change the module, so only a change in Jira replaces it
    if content["module"] != _content((ticket.raw_content or {}).get("fields") or {}, mapped)["module"]:
        metadata["module"] = content["module"]
    moved = ticket.project_id != project.id
    if not (content_changed or moved or any(getattr(ticket, k) != v for k, v in metadata.items())):
        return False

    assign(ticket, metadata)
    ticket.project_id = project.id
    if content_changed:
        assign(ticket, content)
        if ticket.status != JiraTicketStatus.GENERATING:
            restart(ticket)
            ticket.content_changed_at = now
    ticket.raw_content = issue
    ticket.fetched_at = now
    return True


async def _save(
    db: AsyncSession, project: JiraProject, issues: list[dict[str, Any]], user_id: UUID | None
) -> int:
    # Sync All and polling can run at the same time. The lock ends with the transaction.
    await db.execute(select(func.pg_advisory_xact_lock(func.hashtext(f"jira:{project.project_key}"))))
    rows = await db.execute(
        select(JiraTicket)
        .where(JiraTicket.jira_key.in_([i["key"] for i in issues]))
        .execution_options(populate_existing=True)
    )
    known = {ticket.jira_key: ticket for ticket in rows.scalars()}
    mapped = _mapped_fields(project)
    changed = 0
    for issue in issues:
        ticket = known.get(issue["key"])
        if ticket:
            changed += _update(ticket, issue, project, mapped)
            continue
        values = {**_metadata(issue["fields"]), **_content(issue["fields"], mapped)}
        db.add(
            JiraTicket(
                jira_key=issue["key"],
                jira_id=str(issue["id"]),
                project_id=project.id,
                status=JiraTicketStatus.READY_FOR_PARSING,
                raw_content=issue,
                fetched_at=datetime.now(UTC),
                fetched_by=user_id,
                **{column: value for column, value in values.items() if value is not None},
            )
        )
        changed += 1
    await end_obsolete_reviews(db)
    return changed


async def sync_projects(
    db: AsyncSession,
    jira: httpx.AsyncClient,
    projects: Sequence[JiraProject],
    *,
    user_id: UUID | None = None,
    only_updated: bool = False,
) -> SyncResult:
    """Download the tickets of each project. A project that fails does not stop the others."""
    credentials = await require_jira_credentials(db)
    result = SyncResult(synced=0, projects=[], errors=[])
    for project in projects:
        started = datetime.now(UTC)
        jql = project_jql(project, project.last_synced_at if only_updated else None)
        # Ends the read transaction, so that none stays open while Jira answers
        await db.commit()
        try:
            issues = await search_issues(jira, credentials, jql, _wanted_fields(project))
            if not issues:
                await check_project_is_visible(jira, credentials, project.project_key)
        except JiraError as exc:
            result.errors.append(SyncError(projectKey=project.project_key, error=exc.message))
            continue
        # IN takes at most 32,767 values
        for start in range(0, len(issues), 1000):
            result.synced += await _save(db, project, issues[start : start + 1000], user_id)
            await db.commit()
        project.last_synced_at = started
        await db.commit()
        result.projects.append(project.project_key)
    return result


async def resync_tickets(
    db: AsyncSession,
    jira: httpx.AsyncClient,
    ticket_ids: Sequence[UUID],
    visible: ColumnElement[bool],
    user_id: UUID,
) -> tuple[SyncResult, list[JiraProject]]:
    """Download the chosen tickets, also those that the project's filters now leave out."""
    credentials = await require_jira_credentials(db)
    rows = await db.execute(
        select(JiraProject, JiraTicket.jira_key)
        .join(JiraTicket, JiraTicket.project_id == JiraProject.id)
        .where(JiraTicket.id.in_(ticket_ids), visible)
        .order_by(JiraProject.project_key, JiraTicket.jira_key)
    )
    chosen: dict[JiraProject, list[str]] = {}
    for project, key in rows:
        chosen.setdefault(project, []).append(key)
    if not chosen:
        raise NotFoundError("None of the chosen tickets were found")
    result = SyncResult(synced=0, projects=[], errors=[])
    for project, keys in chosen.items():
        fields = _wanted_fields(project)
        # Ends the read transaction, so that none stays open while Jira answers
        await db.commit()
        try:
            sent = await fetch_issues(jira, credentials, keys, fields)
        except JiraError as exc:
            result.errors.append(SyncError(projectKey=project.project_key, error=exc.message))
            continue
        # Jira answers for a moved ticket with its new key, which is not a ticket of this project
        issues = [issue for issue in sent if issue["key"] in keys]
        missing = sorted(set(keys) - {issue["key"] for issue in issues})
        if missing:
            error = (
                f"Jira did not return {', '.join(missing)}. "
                "They are deleted, moved, or hidden from the service account."
            )
            result.errors.append(SyncError(projectKey=project.project_key, error=error))
        result.synced += await _save(db, project, issues, user_id)
        await db.commit()
        result.projects.append(project.project_key)
    return result, list(chosen)


async def sync_ticket(
    db: AsyncSession, jira: httpx.AsyncClient, project: JiraProject, key: str
) -> int:
    """Download one ticket that Jira said has changed.

    Not a search, because Jira's search index can be behind the change."""
    credentials = await require_jira_credentials(db)
    fields = _wanted_fields(project)
    # Ends the read transaction, so that none stays open while Jira answers
    await db.commit()
    sent = await fetch_issues(jira, credentials, [key], fields)
    issues = [i for i in sent if i["key"] == key and _passes_filters(project, i["fields"])]
    changed = await _save(db, project, issues, None) if issues else 0
    await db.commit()
    return changed
