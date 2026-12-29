"""Render the parser prompt for a sample ticket. Ported from NestJS `getPromptPreview`."""

from __future__ import annotations

import json
from typing import Any
from xml.sax.saxutils import escape

import httpx
from fastapi import status

from src.exceptions import AppException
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


def _quote(value: str) -> str:
    """Quote a JQL string. JQL uses the same backslash escapes as JSON."""
    return json.dumps(value, ensure_ascii=False)


async def fetch_sample_issue(
    client: httpx.AsyncClient,
    credentials: dict[str, str],
    project: JiraProject,
    field_ids: list[str],
) -> dict[str, Any] | None:
    """The most recently updated ticket that the project's rules allow, if there is one."""
    jql = f"project = {_quote(project.project_key)}"
    if project.allowed_issue_types:
        types = ",".join(_quote(str(t)) for t in project.allowed_issue_types)
        jql += f" AND issuetype IN ({types})"
    try:
        response = await client.post(
            f"{credentials['jiraBaseUrl']}/rest/api/3/search/jql",
            auth=(credentials["email"], credentials["token"]),
            headers={"Accept": "application/json"},
            json={"jql": f"{jql} ORDER BY updated DESC", "maxResults": 1, "fields": field_ids},
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        raise AppException(
            status.HTTP_502_BAD_GATEWAY,
            f"Jira refused the ticket search (HTTP {exc.response.status_code})",
            "Jira API Error",
        ) from exc
    except httpx.HTTPError as exc:
        raise AppException(
            status.HTTP_502_BAD_GATEWAY, "Unable to reach Jira", "Jira API Error"
        ) from exc
    issues = response.json().get("issues") or []
    return issues[0] if issues else None


def _text(value: Any) -> str:
    """Plain text of a Jira field value, including Atlassian Document Format."""
    if value is None:
        return ""
    if isinstance(value, list):
        return ", ".join(filter(None, map(_text, value)))
    if not isinstance(value, dict):
        return str(value)
    if value.get("type") == "text":
        return str(value.get("text", ""))
    if "content" in value:
        return " ".join(filter(None, map(_text, value["content"])))
    if "comments" in value:
        return "\n".join(filter(None, (_text(c.get("body")) for c in value["comments"])))
    return str(value.get("name") or value.get("value") or value.get("displayName") or "")


def _element(tag: str, value: Any) -> list[str]:
    if tag == "acceptance_criteria":
        criteria = value if isinstance(value, list) else [value]
        inner = [f"  <criterion>{escape(_text(c))}</criterion>" for c in criteria]
        return [f"<{tag}>", *inner, f"</{tag}>"]
    return f"<{tag}>{escape(_text(value))}</{tag}>".split("\n")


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
        if _text(value):
            sections[field.role] += _element(tag, value)
        else:
            sections[field.role].append(f"<!-- {tag}: not populated in this sample ticket -->")
            empty.append(field.id)

    key = issue["key"] if issue else None
    lines = [
        "<ticket>",
        f"  <key>{escape(key or f'{project_key}-SAMPLE')}</key>",
        f"  <summary>{escape(_text(raw.get('summary')) or SAMPLE_SUMMARY)}</summary>",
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
