"""Render the parser prompt for a sample ticket. Ported from NestJS `getPromptPreview`."""

from __future__ import annotations

from typing import Any

import httpx

from src.pipeline.jira.client import field_text, quote, search_issues
from src.pipeline.jira.models import JiraProject
from src.pipeline.jira.prompt import shown_fields, tag_of, ticket_prompt
from src.pipeline.jira.schemas import FieldAssignment, FieldBreakdown, PromptPreviewResponse

# Shown when the project has no tickets yet.
SAMPLE_SUMMARY = "Sample: Password Reset Feature"
SAMPLE_VALUES: dict[str, Any] = {
    "description": "As a user I want to reset my password so I can regain access to my account.",
    "acceptance_criteria": [
        "System sends reset email within 30 seconds",
        "Reset link expires after 24 hours",
    ],
}


async def fetch_sample_issue(
    client: httpx.AsyncClient,
    credentials: dict[str, str],
    project: JiraProject,
    field_ids: list[str],
) -> dict[str, Any] | None:
    """The most recently updated ticket that the project's rules allow, if there is one."""
    jql = f"project = {quote(project.project_key)}"
    if project.allowed_issue_types:
        types = ",".join(quote(str(t)) for t in project.allowed_issue_types)
        jql += f" AND issuetype IN ({types})"
    issues = await search_issues(
        client, credentials, f"{jql} ORDER BY updated DESC", field_ids, limit=1
    )
    return issues[0] if issues else None


def jira_field_ids(assignments: list[FieldAssignment]) -> list[str]:
    ids = (f.id for f in shown_fields(assignments))
    return ["summary", *("comment" if i == "comments" else i for i in ids)]


def render_preview(
    project_key: str,
    assignments: list[FieldAssignment],
    issue: dict[str, Any] | None,
    system_prompt: str,
) -> PromptPreviewResponse:
    raw: dict[str, Any] = (issue or {}).get("fields") or {}

    def value(field: FieldAssignment) -> Any:
        if issue is None:
            return SAMPLE_VALUES.get(tag_of(field))
        return raw.get("comment" if field.id == "comments" else field.id)

    key = issue["key"] if issue else None
    xml, empty = ticket_prompt(
        key or f"{project_key}-SAMPLE",
        field_text(raw.get("summary")) or SAMPLE_SUMMARY,
        assignments,
        value,
        placeholder="not populated in this sample ticket",
    )

    def with_role(role: str) -> list[str]:
        return [a.id for a in assignments if a.id != "summary" and a.role == role]

    return PromptPreviewResponse(
        xml=xml,
        systemPrompt=system_prompt,
        sampleTicketKey=key,
        fieldBreakdown=FieldBreakdown(
            primary=with_role("primary"),
            context=with_role("context"),
            excluded=with_role("excluded"),
        ),
        emptyFields=empty,
    )
