"""The contract is `frontend/src/types/jira.types.ts` and `getTickets` in the legacy service."""

from __future__ import annotations

from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn, connect

URL = "/api/v1/jira/tickets"


@pytest.fixture
async def admin(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "admin")


@pytest.fixture
def tickets(migrated_client: AsyncClient, empty_database: str) -> dict[str, UUID]:
    """Needs the tables, so it asks for the client. IDs by Jira key. DM-1 to DM-4 score 100, 67, 33 and nothing."""
    dm, web = uuid4(), uuid4()
    rows = [
        ("DM-1", dm, "Log in", "Story", "High", "new", 9, 100),
        ("DM-2", dm, "Log out", "Bug", "Low", "ready_for_generation", 6, 67),
        ("DM-3", dm, "Reset 100% of it", "Story", "Low", "new", 3, 33),
        ("DM-4", dm, "Register", "Task", "Low", "new", None, None),
        ("WEB-1", web, "Search", "Story", "Low", "new", None, None),
    ]
    ids = {}
    with connect(empty_database) as database:
        for project_id, key in ((dm, "DM"), (web, "WEB")):
            database.execute(
                "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
                " VALUES (%s, %s, %s, %s)",
                (project_id, key, key, uuid4()),
            )
        for key, *values in rows:
            ids[key] = uuid4()
            database.execute(
                "INSERT INTO jira_tickets (id, jira_key, jira_id, project_id, summary, issue_type,"
                " priority, status, requirement_score, requirement_score_pct)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (ids[key], key, key, *values),
            )
    return ids


@pytest.mark.usefixtures("tickets")
async def test_the_list_applies_each_filter_of_the_page(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    async def keys(**filters: str) -> list[str]:
        response = await migrated_client.get(URL, params=filters, headers=admin)
        assert response.status_code == 200, response.text
        assert response.json()["pagination"]["total"] == len(response.json()["data"])
        return sorted(t["jiraKey"] for t in response.json()["data"])

    assert await keys(projectKey="WEB") == ["WEB-1"]
    assert await keys(issueType="story") == ["DM-1", "DM-3", "WEB-1"]
    assert await keys(priority="High") == ["DM-1"]
    assert await keys(status="ready_for_generation") == ["DM-2"]
    assert await keys(reqScoreLabel="Ready") == ["DM-1"]
    assert await keys(reqScoreLabel="Needs a person") == ["DM-2"]
    assert await keys(reqScoreLabel="Too low") == ["DM-3"]
    assert await keys(reqScoreLabel="Unscored") == ["DM-4", "WEB-1"]
    assert await keys(search="web-1") == ["WEB-1"]
    assert await keys(search="%") == ["DM-3"]
    assert await keys(projectKey="DM", issueType="Story") == ["DM-1", "DM-3"]


async def test_a_ticket_has_its_project_score_label_and_jira_link(
    migrated_client: AsyncClient, admin: dict[str, str], tickets: dict[str, UUID]
) -> None:
    await migrated_client.patch(
        "/api/v1/settings/jira", json={"jiraBaseUrl": "https://jira.example.com/"}, headers=admin
    )

    listed = await migrated_client.get(URL, params={"search": "DM-2"}, headers=admin)
    detail = await migrated_client.get(f"{URL}/{tickets['DM-2']}", headers=admin)

    for ticket in (listed.json()["data"][0], detail.json()):
        assert (
            ticket["projectKey"],
            ticket["requirementScoreLabel"],
            ticket["externalUrl"],
        ) == ("DM", "Needs a person", "https://jira.example.com/browse/DM-2")


async def test_the_counters_follow_tickets_and_generation_jobs(
    migrated_client: AsyncClient,
    empty_database: str,
    admin: dict[str, str],
    tickets: dict[str, UUID],
) -> None:
    jobs = [("DM-1", "completed"), ("DM-1", "completed"), ("DM-2", "queued"), ("DM-3", "failed")]
    with connect(empty_database) as database:
        for key, status in jobs:
            database.execute(
                "INSERT INTO generation_jobs (ticket_id, status, user_id) VALUES (%s, %s, %s)",
                (tickets[key], status, uuid4()),
            )

    stats = (await migrated_client.get(f"{URL}/stats", headers=admin)).json()

    assert stats == {
        "total": 5,
        "ready": 1,
        "new": 4,
        "generated": 1,
        "inProgress": 1,
        "failed": 1,
        "lastSyncedAt": None,
    }


async def test_the_label_of_a_score_says_what_happens_next(
    migrated_client: AsyncClient,
    empty_database: str,
    admin: dict[str, str],
    tickets: dict[str, UUID],
) -> None:
    async def labels() -> dict[str, str]:
        response = await migrated_client.get(URL, params={"projectKey": "DM"}, headers=admin)
        return {t["jiraKey"]: t["requirementScoreLabel"] for t in response.json()["data"]}

    async def keys(label: str) -> list[str]:
        response = await migrated_client.get(URL, params={"reqScoreLabel": label}, headers=admin)
        return sorted(t["jiraKey"] for t in response.json()["data"])

    with connect(empty_database) as database:
        # A missed must-have
        database.execute("UPDATE jira_tickets SET hitl_required = true WHERE jira_key = 'DM-1'")

    assert await labels() == {
        "DM-1": "Needs a person",
        "DM-2": "Needs a person",
        "DM-3": "Too low",
        "DM-4": "Unscored",
    }
    assert await keys("Needs a person") == ["DM-1", "DM-2"]
    assert await keys("Ready") == []

    saved = await migrated_client.put(
        "/api/v1/quality-rules/limits", json={"rejectedUpTo": 2, "readyFrom": 6}, headers=admin
    )
    assert saved.status_code < 300, saved.text

    assert (await labels())["DM-2"] == "Ready"
    assert (await labels())["DM-3"] == "Needs a person"
    assert await keys("Ready") == ["DM-2"]
    assert await keys("Too low") == []
