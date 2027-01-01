from __future__ import annotations

import json
from collections.abc import AsyncGenerator, Callable
from typing import Any

import httpx
import pytest
from httpx import AsyncClient
from src.main import app
from src.pipeline.jira.dependencies import get_jira_client
from tests.conftest import SignIn

URL = "/api/v1/jira/projects/TES/prompt-preview"

# Shape: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/
ISSUE: dict[str, Any] = {
    "id": "10002",
    "key": "TES-7",
    "fields": {
        "summary": "Reset a forgotten password",
        "description": {
            "type": "doc",
            "version": 1,
            "content": [
                {
                    "type": "paragraph",
                    "content": [{"type": "text", "text": "Email a <link> & expire it"}],
                }
            ],
        },
        "priority": {"name": "High"},
        "labels": [],
        "customfield_10074": "Link works once",
    },
}

FakeJira = Callable[[int, dict[str, Any]], list[dict[str, Any]]]


@pytest.fixture
def fake_jira() -> Any:
    """Answer the next Jira searches, and record what was asked."""
    requests: list[dict[str, Any]] = []

    def answer(status: int, body: dict[str, Any]) -> list[dict[str, Any]]:
        def handle(request: httpx.Request) -> httpx.Response:
            requests.append(json.loads(request.content))
            return httpx.Response(status, json=body)

        async def client() -> AsyncGenerator[AsyncClient, None]:
            async with AsyncClient(transport=httpx.MockTransport(handle)) as jira:
                yield jira

        app.dependency_overrides[get_jira_client] = client
        return requests

    yield answer
    app.dependency_overrides.pop(get_jira_client, None)


@pytest.fixture
async def admin(migrated_client: AsyncClient, sign_in: SignIn) -> dict[str, str]:
    """An admin with a Jira service account and the project TES."""
    headers = await sign_in("ada", "admin")
    await migrated_client.patch(
        "/api/v1/settings/jira",
        headers=headers,
        json={
            "jiraBaseUrl": "https://jira.example.com",
            "serviceAccountEmail": "svc@example.com",
            "serviceAccountToken": "synthetic",
        },
    )
    await migrated_client.post(
        "/api/v1/jira/projects",
        headers=headers,
        json={"projectKey": "TES", "projectName": "Test", "allowedIssueTypes": ["Story"]},
    )
    return headers


async def test_preview_puts_ticket_fields_in_their_sections(
    migrated_client: AsyncClient, admin: dict[str, str], fake_jira: FakeJira
) -> None:
    searches = fake_jira(200, {"issues": [ISSUE]})

    response = await migrated_client.post(
        URL,
        headers=admin,
        json={
            "fieldsToExtract": [
                {"id": "summary", "role": "primary"},
                {"id": "description", "role": "primary"},
                {"id": "customfield_10074", "role": "primary", "mapTo": "acceptanceCriteria"},
                {"id": "priority", "role": "context"},
                {"id": "labels", "role": "context"},
                {"id": "comments", "role": "excluded"},
            ]
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["xml"] == (
        "Parse the following Jira ticket and extract structured fields:\n\n"
        "<ticket>\n"
        "  <key>TES-7</key>\n"
        "  <summary>Reset a forgotten password</summary>\n"
        "  <primary_fields>\n"
        "    <description>Email a &lt;link&gt; &amp; expire it</description>\n"
        "    <acceptance_criteria>\n"
        "      <criterion>Link works once</criterion>\n"
        "    </acceptance_criteria>\n"
        "  </primary_fields>\n"
        "  <context_fields>\n"
        "    <priority>High</priority>\n"
        "    <!-- labels: not populated in this sample ticket -->\n"
        "  </context_fields>\n"
        "</ticket>"
    )
    assert body["sampleTicketKey"] == "TES-7"
    assert body["fieldBreakdown"] == {
        "primary": ["description", "customfield_10074"],
        "context": ["priority", "labels"],
        "excluded": ["comments"],
    }
    assert body["emptyFields"] == ["labels"]
    # Only what comes from the ticket
    assert "systemPrompt" not in body
    assert searches[0]["jql"] == (
        'project = "TES" AND issuetype IN ("Story") ORDER BY updated DESC'
    )
    assert "customfield_10074" in searches[0]["fields"]


async def test_preview_without_tickets_shows_a_marked_sample(
    migrated_client: AsyncClient, admin: dict[str, str], fake_jira: FakeJira
) -> None:
    fake_jira(200, {"issues": []})

    response = await migrated_client.post(URL, headers=admin, json={"fieldsToExtract": []})

    body = response.json()
    assert body["sampleTicketKey"] is None
    assert "<key>TES-SAMPLE</key>" in body["xml"]
    assert "<description>As a user I want to reset my password" in body["xml"]


@pytest.mark.parametrize("issues", [[ISSUE], []])
async def test_preview_of_only_the_summary_adds_no_other_field(
    migrated_client: AsyncClient,
    admin: dict[str, str],
    fake_jira: FakeJira,
    issues: list[dict[str, Any]],
) -> None:
    searches = fake_jira(200, {"issues": issues})

    response = await migrated_client.post(
        URL, headers=admin, json={"fieldsToExtract": [{"id": "summary", "role": "primary"}]}
    )

    body = response.json()
    assert "_fields>" not in body["xml"]
    assert body["emptyFields"] == []
    assert searches[0]["fields"] == ["summary"]


async def test_preview_uses_the_saved_fields_when_none_are_sent(
    migrated_client: AsyncClient, admin: dict[str, str], fake_jira: FakeJira
) -> None:
    fake_jira(200, {"issues": [ISSUE]})
    await migrated_client.patch(
        "/api/v1/jira/projects/TES",
        headers=admin,
        json={"fieldsToExtract": [{"id": "priority", "role": "context"}]},
    )

    response = await migrated_client.post(URL, headers=admin, json={})

    assert response.json()["fieldBreakdown"]["context"] == ["priority"]


async def test_preview_reports_a_jira_failure(
    migrated_client: AsyncClient, admin: dict[str, str], fake_jira: FakeJira
) -> None:
    fake_jira(401, {})

    response = await migrated_client.post(URL, headers=admin, json={"fieldsToExtract": []})

    assert response.status_code == 502
    assert response.json()["message"] == "Jira refused the ticket search (HTTP 401)"


async def test_preview_refuses_a_field_id_that_is_not_a_jira_id(
    migrated_client: AsyncClient, admin: dict[str, str], fake_jira: FakeJira
) -> None:
    searches = fake_jira(200, {"issues": [ISSUE]})

    response = await migrated_client.post(
        URL, headers=admin, json={"fieldsToExtract": [{"id": "a><b", "role": "primary"}]}
    )

    assert response.status_code == 422
    assert searches == []


async def test_preview_is_for_admins(
    migrated_client: AsyncClient, admin: dict[str, str], sign_in: SignIn
) -> None:
    lead = await sign_in("lee", "qa_lead")

    response = await migrated_client.post(URL, headers=lead, json={"fieldsToExtract": []})

    assert response.status_code == 403
