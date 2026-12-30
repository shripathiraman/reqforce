"""Render the parser prompt for a sample ticket. Ported from NestJS `getPromptPreview`."""

from __future__ import annotations

from typing import Any
from xml.sax.saxutils import escape

import httpx

from src.pipeline.jira.client import field_text, quote, search_issues
from src.pipeline.jira.models import JiraProject
from src.pipeline.jira.schemas import FieldAssignment, FieldBreakdown, PromptPreviewResponse

TAGS = {"acceptanceCriteria": "acceptance_criteria", "storyPoints": "story_points"}
# What the parser gets when a project has no assignments.
DEFAULT_FIELDS = ["description", "comments", "priority", "labels"]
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


def _element(tag: str, value: Any) -> list[str]:
    if tag == "acceptance_criteria":
        criteria = value if isinstance(value, list) else [value]
        inner = [f"  <criterion>{escape(field_text(c))}</criterion>" for c in criteria]
        return [f"<{tag}>", *inner, f"</{tag}>"]
    return f"<{tag}>{escape(field_text(value))}</{tag}>".split("\n")


def _shown_fields(assignments: list[FieldAssignment]) -> list[FieldAssignment]:
    """The fields in the prompt. The summary is not one: it always sits at the ticket root."""
    chosen = assignments or [FieldAssignment(id=i, role="primary") for i in DEFAULT_FIELDS]
    return [f for f in chosen if f.id != "summary" and f.role != "excluded"]


def jira_field_ids(assignments: list[FieldAssignment]) -> list[str]:
    ids = (f.id for f in _shown_fields(assignments))
    return ["summary", *("comment" if i == "comments" else i for i in ids)]


def render_preview(
    project_key: str,
    assignments: list[FieldAssignment],
    issue: dict[str, Any] | None,
    system_prompt: str,
) -> PromptPreviewResponse:
    raw: dict[str, Any] = (issue or {}).get("fields") or {}

    empty: list[str] = []
    sections: dict[str, list[str]] = {"primary": [], "context": []}
    for field in _shown_fields(assignments):
        column = field.mapTo or field.id
        tag = TAGS.get(column, column)
        value = raw.get("comment" if field.id == "comments" else field.id)
        if issue is None:
            value = SAMPLE_VALUES.get(tag)
        if field_text(value):
            sections[field.role] += _element(tag, value)
        else:
            sections[field.role].append(f"<!-- {tag}: not populated in this sample ticket -->")
            empty.append(field.id)

    key = issue["key"] if issue else None
    lines = [
        "<ticket>",
        f"  <key>{escape(key or f'{project_key}-SAMPLE')}</key>",
        f"  <summary>{escape(field_text(raw.get('summary')) or SAMPLE_SUMMARY)}</summary>",
    ]
    for name, content in sections.items():
        if content:
            indented = [f"    {line}" for line in content]
            lines += [f"  <{name}_fields>", *indented, f"  </{name}_fields>"]
    lines.append("</ticket>")

    def with_role(role: str) -> list[str]:
        return [a.id for a in assignments if a.id != "summary" and a.role == role]

    return PromptPreviewResponse(
        xml="Parse the following Jira ticket and extract structured fields:\n\n" + "\n".join(lines),
        systemPrompt=system_prompt,
        sampleTicketKey=key,
        fieldBreakdown=FieldBreakdown(
            primary=with_role("primary"),
            context=with_role("context"),
            excluded=with_role("excluded"),
        ),
        emptyFields=empty,
    )
