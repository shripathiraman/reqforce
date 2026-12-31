"""Setting up a Jira project. Expected values come from docs/specs/connector-settings.md."""

from __future__ import annotations

from typing import Any

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn
from tests.fake_jira import API, FakeJira, Headers, issue
from tests.fake_llm import Execute

PROJECTS = f"{API}/projects"
SETTINGS = {
    "allowedIssueTypes": ["Story"],
    "triggerStatuses": ["Ready for QA"],
    "syncMode": "auto",
    "fieldsToExtract": [
        {"id": "customfield_1", "role": "primary", "mapTo": "acceptanceCriteria"}
    ],
    "conditions": [{"field": "labels", "operator": "hasLabel", "value": "wip"}],
}


@pytest.fixture
async def lead(jira_admin: Headers, sign_in: SignIn) -> Headers:
    """Jira is connected."""
    return await sign_in("lea", "qa_lead")


async def test_a_lead_chooses_from_the_projects_in_jira(
    migrated_client: AsyncClient, lead: Headers, jira: FakeJira, monitor: Any
) -> None:
    jira.issues = {"DM": [], "PAY": [], "WEB": []}
    await monitor("PAY")

    response = await migrated_client.get(f"{PROJECTS}/available", headers=lead)

    # Two on a page, and PAY is there already
    assert response.json() == [
        {"key": "DM", "name": "DM in Jira"},
        {"key": "WEB", "name": "WEB in Jira"},
    ]


async def test_the_choices_of_a_project_come_from_jira(
    migrated_client: AsyncClient, lead: Headers, jira: FakeJira
) -> None:
    jira.issues = {"DM": []}

    choices = (await migrated_client.get(f"{PROJECTS}/dm/choices", headers=lead)).json()

    assert choices["issueTypes"] == ["Bug", "Story"]
    assert choices["statuses"] == ["To Do", "Ready for QA"]
    assert {"id": "customfield_1", "name": "Criteria", "custom": True} in choices["fields"]
    assert {"id": "description", "name": "Description", "custom": False} in choices["fields"]
    # Jira fills these in itself
    assert "watches" not in {field["id"] for field in choices["fields"]}


async def test_a_project_that_jira_hides_has_no_choices(
    migrated_client: AsyncClient, lead: Headers, jira: FakeJira
) -> None:
    response = await migrated_client.get(f"{PROJECTS}/NOPE/choices", headers=lead)

    assert response.status_code == 502
    assert "cannot see this project" in response.json()["message"]


async def test_a_lead_sets_up_a_project_in_one_go(
    migrated_client: AsyncClient, lead: Headers, sign_in: SignIn
) -> None:
    await sign_in("tess", "qa_tester")
    people = (await migrated_client.get(f"{API}/people", headers=lead)).json()
    assert [(p["name"], p["role"], p["projects"]) for p in people] == [("tess", "qa_tester", [])]

    added = await migrated_client.post(
        PROJECTS,
        headers=lead,
        json={
            "projectKey": "dm",
            "projectName": "Demo",
            **SETTINGS,
            "memberIds": [people[0]["id"]],
        },
    )

    assert added.status_code == 201, added.text
    [listed] = (await migrated_client.get(PROJECTS, headers=lead)).json()
    assert (listed["projectKey"], listed["projectName"], listed["pollingEnabled"]) == (
        "DM",
        "Demo",
        True,
    )
    assert {name: listed[name] for name in SETTINGS} == SETTINGS
    people = (await migrated_client.get(f"{API}/people", headers=lead)).json()
    assert people[0]["projects"] == ["DM"]


async def test_saving_a_project_replaces_its_settings_and_people(
    migrated_client: AsyncClient, lead: Headers, sign_in: SignIn, monitor: Any, execute: Execute
) -> None:
    await monitor("DM")
    await sign_in("tess", "qa_tester")
    await sign_in("vic", "viewer")
    ids = {
        p["name"]: p["id"]
        for p in (await migrated_client.get(f"{API}/people", headers=lead)).json()
    }

    for names in (["tess"], ["tess", "vic"], ["vic"]):
        saved = await migrated_client.patch(
            f"{PROJECTS}/DM",
            headers=lead,
            json={**SETTINGS, "memberIds": [ids[name] for name in names]},
        )
        assert saved.status_code == 200, saved.text
        assert saved.json()["triggerStatuses"] == ["Ready for QA"]
        members = {
            p["name"]
            for p in (await migrated_client.get(f"{API}/people", headers=lead)).json()
            if p["projects"]
        }
        assert members == set(names)

    # Who already had access is not added again
    assert execute("SELECT count(*) FROM project_members") == [(1,)]


@pytest.mark.parametrize(
    "change",
    [
        {"syncMode": "sometimes"},
        {"conditions": [{"field": "labels", "operator": "hasLabel", "value": " "}]},
        {"conditions": [{"field": "shoe size", "operator": "isEmpty"}]},
        {"memberIds": ["00000000-0000-4000-8000-000000000000"]},
    ],
    ids=["mode", "no value", "field", "person"],
)
async def test_settings_that_make_no_sense_are_refused(
    migrated_client: AsyncClient, lead: Headers, monitor: Any, change: dict[str, Any]
) -> None:
    await monitor("DM")

    response = await migrated_client.patch(
        f"{PROJECTS}/DM", headers=lead, json={**SETTINGS, "memberIds": [], **change}
    )

    assert response.status_code in (404, 422)
    [project] = (await migrated_client.get(PROJECTS, headers=lead)).json()
    assert project["allowedIssueTypes"] == []


async def test_a_lead_sees_the_connection_but_not_the_account(
    migrated_client: AsyncClient, lead: Headers
) -> None:
    connection = await migrated_client.get(f"{API}/connection", headers=lead)

    assert connection.json() == {
        "address": "https://jira.example.com",
        "isConfigured": True,
        "intervalMinutes": 15,
        "lastRunAt": None,
        "errors": [],
    }
    account = await migrated_client.get("/api/v1/settings/jira", headers=lead)
    interval = await migrated_client.put(
        f"{API}/polling", headers=lead, json={"intervalMinutes": 5}
    )
    assert (account.status_code, interval.status_code) == (403, 403)


async def test_testers_cannot_set_up_projects(
    migrated_client: AsyncClient, monitor: Any, sign_in: SignIn
) -> None:
    await monitor("DM")
    tester = await sign_in("tess", "qa_tester")

    answers = [
        await migrated_client.get(f"{PROJECTS}/available", headers=tester),
        await migrated_client.get(f"{PROJECTS}/DM/choices", headers=tester),
        await migrated_client.get(f"{API}/people", headers=tester),
        await migrated_client.get(f"{API}/connection", headers=tester),
        await migrated_client.post(PROJECTS, headers=tester, json={"projectKey": "X"}),
        await migrated_client.patch(f"{PROJECTS}/DM", headers=tester, json=SETTINGS),
        await migrated_client.delete(f"{PROJECTS}/DM", headers=tester),
    ]

    assert {answer.status_code for answer in answers} == {403}


async def test_a_removed_project_keeps_its_tickets_for_when_it_comes_back(
    migrated_client: AsyncClient, lead: Headers, jira: FakeJira, monitor: Any
) -> None:
    jira.issues = {"DM": [issue("DM-1", "Log in")]}
    await monitor("DM")
    await migrated_client.post(f"{PROJECTS}/sync", headers=lead, json={})

    removed = await migrated_client.delete(f"{PROJECTS}/dm", headers=lead)

    assert removed.status_code == 204
    assert (await migrated_client.get(PROJECTS, headers=lead)).json() == []
    await monitor("DM")
    await migrated_client.post(f"{PROJECTS}/sync", headers=lead, json={})
    tickets = (await migrated_client.get(f"{API}/tickets", headers=lead)).json()["data"]
    assert [ticket["jiraKey"] for ticket in tickets] == ["DM-1"]
