"""Calls to Jira Cloud, and the text of the values it returns."""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import status

from src.exceptions import AppException

PAGE_SIZE = 100
PROJECT_PAGE_SIZE = 50
# The most that Jira sends in one bulk fetch
FETCH_SIZE = 100
# The parts of Atlassian Document Format that hold words. The others hold blocks.
TEXT_BLOCKS = {"paragraph", "heading", "codeBlock"}


@asynccontextmanager
async def jira_connection() -> AsyncGenerator[httpx.AsyncClient, None]:
    async with httpx.AsyncClient(timeout=15.0) as client:
        yield client


class JiraError(AppException):
    def __init__(self, message: str) -> None:
        super().__init__(status.HTTP_502_BAD_GATEWAY, message, "Jira API Error")


def quote(value: str) -> str:
    """Quote a JQL string. JQL uses the same backslash escapes as JSON."""
    return json.dumps(value, ensure_ascii=False)


def _reason(response: httpx.Response) -> str:
    try:
        messages = response.json().get("errorMessages") or []
    except (ValueError, AttributeError):
        return ""
    return ": " + " ".join(map(str, messages)) if messages else ""


async def _send(
    client: httpx.AsyncClient, credentials: dict[str, str], method: str, path: str, **options: Any
) -> httpx.Response:
    try:
        return await client.request(
            method,
            f"{credentials['jiraBaseUrl']}/rest/api/3/{path}",
            auth=(credentials["email"], credentials["token"]),
            headers={"Accept": "application/json"},
            **options,
        )
    except httpx.HTTPError as exc:
        raise JiraError("Unable to reach Jira") from exc


async def search_issues(
    client: httpx.AsyncClient,
    credentials: dict[str, str],
    jql: str,
    fields: list[str],
    limit: int | None = None,
) -> list[dict[str, Any]]:
    """Every ticket that matches, or the first `limit`, which is at most one page."""
    issues: dict[str, dict[str, Any]] = {}
    body: dict[str, Any] = {"jql": jql, "maxResults": limit or PAGE_SIZE, "fields": fields}
    while True:
        response = await _send(client, credentials, "POST", "search/jql", json=body)
        if response.status_code != 200:
            raise JiraError(
                f"Jira refused the ticket search (HTTP {response.status_code}){_reason(response)}"
            )
        page = response.json()
        issues.update((issue["key"], issue) for issue in page.get("issues") or [])
        token = page.get("nextPageToken")
        # Jira has been seen to repeat a token, which would never end.
        if limit or not token or token == body.get("nextPageToken"):
            return list(issues.values())
        body["nextPageToken"] = token


async def fetch_issues(
    client: httpx.AsyncClient, credentials: dict[str, str], keys: list[str], fields: list[str]
) -> list[dict[str, Any]]:
    """The tickets with these keys. Jira leaves out those it cannot find, unlike a search by key,
    which fails as a whole."""
    issues: list[dict[str, Any]] = []
    for start in range(0, len(keys), FETCH_SIZE):
        body = {"issueIdsOrKeys": keys[start : start + FETCH_SIZE], "fields": fields}
        response = await _send(client, credentials, "POST", "issue/bulkfetch", json=body)
        if response.status_code != 200:
            raise JiraError(
                f"Jira refused to send the tickets (HTTP {response.status_code}){_reason(response)}"
            )
        issues += response.json().get("issues") or []
    return issues


async def check_project_is_visible(
    client: httpx.AsyncClient, credentials: dict[str, str], project_key: str
) -> None:
    """Jira answers a search in a project it hides from the account with no tickets, not an error."""
    response = await _send(client, credentials, "GET", f"project/{project_key}")
    if response.status_code != 200:
        raise JiraError(
            f"The Jira service account cannot see this project (HTTP {response.status_code})"
        )


async def _read(
    client: httpx.AsyncClient, credentials: dict[str, str], path: str, **params: Any
) -> Any:
    response = await _send(client, credentials, "GET", path, params=params)
    if response.status_code != 200:
        raise JiraError(f"Jira refused the request (HTTP {response.status_code}){_reason(response)}")
    return response.json()


async def list_jira_projects(
    client: httpx.AsyncClient, credentials: dict[str, str]
) -> list[dict[str, Any]]:
    """Every project that the service account can see."""
    projects: list[dict[str, Any]] = []
    while True:
        page = await _read(
            client,
            credentials,
            "project/search",
            startAt=len(projects),
            maxResults=PROJECT_PAGE_SIZE,
            orderBy="key",
        )
        projects += page["values"]
        if page.get("isLast", True) or not page["values"]:
            return projects


async def project_statuses(
    client: httpx.AsyncClient, credentials: dict[str, str], project_key: str
) -> list[dict[str, Any]]:
    """The ticket types of a project, each with its statuses."""
    result: list[dict[str, Any]] = await _read(
        client, credentials, f"project/{project_key}/statuses"
    )
    return result


async def list_fields(
    client: httpx.AsyncClient, credentials: dict[str, str]
) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = await _read(client, credentials, "field")
    return result


def field_text(value: Any) -> str:
    """Plain text of a Jira field value, including Atlassian Document Format."""
    if value is None:
        return ""
    if isinstance(value, list):
        return ", ".join(filter(None, map(field_text, value)))
    if not isinstance(value, dict):
        return str(value)
    if value.get("type") == "text":
        return str(value.get("text", ""))
    if value.get("type") == "hardBreak":
        return "\n"
    if "content" in value:
        parts = list(map(field_text, value["content"]))
        if value.get("type") in TEXT_BLOCKS:
            return "".join(parts)
        # Lists are often the acceptance criteria, so the items stay apart
        text = "\n".join(filter(None, parts))
        return f"- {text}" if value.get("type") == "listItem" else text
    if "comments" in value:
        return "\n".join(filter(None, (field_text(c.get("body")) for c in value["comments"])))
    return str(value.get("name") or value.get("value") or value.get("displayName") or "")


def description_text(description: str | None) -> str:
    """A description from Jira is stored as the JSON of its document. An edited one is text."""
    if not description:
        return ""
    if description.startswith("{"):
        try:
            return field_text(json.loads(description))
        except ValueError:
            pass
    return description
