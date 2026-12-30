from __future__ import annotations

import asyncio
import json
import re
import threading
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any
from uuid import uuid4

import pytest
from httpx import AsyncClient
from src.config import settings
from src.pipeline.jira import tasks
from tests.conftest import SignIn, connect
from tests.fake_jira import API, FakeJira, Headers, issue


@pytest.fixture
def admin(jira_admin: Headers) -> Headers:
    return jira_admin


async def sync(client: AsyncClient, headers: Headers) -> dict[str, Any]:
    response = await client.post(f"{API}/projects/sync", headers=headers, json={})
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


async def tickets(client: AsyncClient, headers: Headers) -> dict[str, dict[str, Any]]:
    response = await client.get(f"{API}/tickets?pageSize=100", headers=headers)
    return {t["jiraKey"]: t for t in response.json()["data"]}


async def test_sync_downloads_every_page_of_tickets(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM", allowedIssueTypes=["Story"], triggerStatuses=["To Do"])
    jira.issues["DM"] = [issue(f"DM-{n}", f"Story {n}") for n in range(1, 6)]

    result = await sync(migrated_client, admin)

    assert result == {"synced": 5, "projects": ["DM"], "errors": []}
    saved = await tickets(migrated_client, admin)
    assert sorted(saved) == ["DM-1", "DM-2", "DM-3", "DM-4", "DM-5"]
    assert saved["DM-1"]["status"] == "ready_for_parsing"
    assert jira.searches[0]["jql"] == (
        'project = "DM" AND issuetype IN ("Story") AND status IN ("To Do") ORDER BY updated DESC'
    )
    project = (await migrated_client.get(f"{API}/projects", headers=admin)).json()[0]
    assert project["ticketCount"] == 5
    assert project["lastSyncedAt"]
    stats = (await migrated_client.get(f"{API}/tickets/stats", headers=admin)).json()
    assert datetime.fromisoformat(stats["lastSyncedAt"]) == datetime.fromisoformat(
        project["lastSyncedAt"]
    )


async def test_sync_reads_the_mapped_fields(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor(
        "DM",
        fieldsToExtract=[
            {"id": "customfield_10074", "role": "primary", "mapTo": "acceptanceCriteria"},
            {"id": "customfield_5", "role": "context", "mapTo": "storyPoints"},
        ],
    )
    text = {"type": "doc", "content": [{"type": "text", "text": "Link works once"}]}
    jira.issues["DM"] = [
        issue(
            "DM-1",
            "Reset password",
            description=text,
            customfield_10074=text,
            customfield_5=3,
            components=[{"name": "Login"}],
            assignee={"displayName": "Tess"},
            labels=["auth"],
        )
    ]

    await sync(migrated_client, admin)

    ticket = (await tickets(migrated_client, admin))["DM-1"]
    assert ticket["acceptanceCriteria"] == ["Link works once"]
    assert ticket["storyPoints"] == 3
    assert ticket["module"] == "Login"
    assert ticket["assignee"] == "Tess"
    assert ticket["labels"] == ["auth"]
    assert json.loads(ticket["description"]) == text
    assert {"customfield_10074", "customfield_5"} <= set(jira.searches[0]["fields"])


async def test_a_second_sync_only_restarts_tickets_with_new_content(
    migrated_client: AsyncClient,
    admin: Headers,
    monitor: Any,
    jira: FakeJira,
    empty_database: str,
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue(f"DM-{n}", "Old") for n in range(1, 5)]
    await sync(migrated_client, admin)
    with connect(empty_database) as database:
        database.execute(
            "UPDATE jira_tickets SET status = 'generated', requirement_score = 7,"
            " parsed_fields = '{\"a\": 1}'"
        )
        database.execute("UPDATE jira_tickets SET status = 'generating' WHERE jira_key = 'DM-4'")
    jira.issues["DM"] = [
        issue("DM-1", "Old"),
        issue("DM-2", "Old", status={"name": "Done"}),
        issue("DM-3", "New"),
        issue("DM-4", "New"),
    ]

    result = await sync(migrated_client, admin)

    assert result["synced"] == 3
    saved = await tickets(migrated_client, admin)
    assert {k: (t["summary"], t["jiraStatus"], t["status"], t["requirementScore"]) for k, t in saved.items()} == {
        "DM-1": ("Old", "To Do", "generated", 7),
        "DM-2": ("Old", "Done", "generated", 7),
        "DM-3": ("New", "To Do", "ready_for_parsing", None),
        "DM-4": ("New", "To Do", "generating", 7),
    }
    assert saved["DM-3"]["parsedFields"] is None


async def test_other_changed_fields_are_saved_without_parsing_again(
    migrated_client: AsyncClient,
    admin: Headers,
    monitor: Any,
    jira: FakeJira,
    empty_database: str,
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Story", customfield_10016=3)]
    await sync(migrated_client, admin)
    with connect(empty_database) as database:
        database.execute("UPDATE jira_tickets SET status = 'generated'")
    jira.issues["DM"] = [
        issue(
            "DM-1",
            "Story",
            customfield_10016=5,
            issuetype={"name": "Bug"},
            components=[{"name": "Login"}],
        )
    ]

    assert (await sync(migrated_client, admin))["synced"] == 1
    assert (await sync(migrated_client, admin))["synced"] == 0

    ticket = (await tickets(migrated_client, admin))["DM-1"]
    assert (ticket["storyPoints"], ticket["issueType"], ticket["module"], ticket["status"]) == (
        5,
        "Bug",
        "Login",
        "generated",
    )


async def test_an_edit_in_reqforce_survives_a_sync(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Old")]
    await sync(migrated_client, admin)
    ticket_id = (await tickets(migrated_client, admin))["DM-1"]["id"]
    await migrated_client.patch(
        f"{API}/tickets/{ticket_id}", headers=admin, json={"description": "Clearer"}
    )

    await sync(migrated_client, admin)

    assert (await tickets(migrated_client, admin))["DM-1"]["description"] == "Clearer"


async def test_a_project_added_again_gets_its_old_tickets_back(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Old")]
    await sync(migrated_client, admin)
    project = (await migrated_client.get(f"{API}/projects", headers=admin)).json()[0]
    await migrated_client.delete(f"{API}/projects/{project['id']}", headers=admin)
    assert await tickets(migrated_client, admin) == {}
    await monitor("DM")

    await sync(migrated_client, admin)

    assert list(await tickets(migrated_client, admin)) == ["DM-1"]


async def test_one_failing_project_does_not_stop_the_others(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    for key in ("BAD", "GONE", "DM"):
        await monitor(key)
    jira.issues["DM"] = [issue("DM-1", "Story")]

    result = await sync(migrated_client, admin)

    assert result["synced"] == 1
    assert result["projects"] == ["DM"]
    errors = {e["projectKey"]: e["error"] for e in result["errors"]}
    assert errors["BAD"] == "Jira refused the ticket search (HTTP 400): The project is archived."
    assert errors["GONE"] == "The Jira service account cannot see this project (HTTP 404)"


async def test_sync_without_a_service_account_says_so(
    migrated_client: AsyncClient, sign_in: SignIn, jira: FakeJira
) -> None:
    headers = await sign_in("ada", "admin")
    await migrated_client.post(
        f"{API}/projects", headers=headers, json={"projectKey": "DM", "projectName": "DM"}
    )

    response = await migrated_client.post(f"{API}/projects/sync", headers=headers, json={})

    assert response.status_code == 400
    assert "No Jira workspace credentials configured" in response.json()["message"]


async def test_sync_of_one_project_leaves_the_others(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM")
    await monitor("TES")
    jira.issues = {"DM": [issue("DM-1", "Story")], "TES": [issue("TES-1", "Story")]}

    response = await migrated_client.post(f"{API}/projects/dm/sync", headers=admin, json={})

    assert response.json() == {"synced": 1, "projects": ["DM"], "errors": []}
    assert list(await tickets(migrated_client, admin)) == ["DM-1"]


# ── Polling ──────────────────────────────────────────────────────────
@pytest.fixture
def poll(jira: FakeJira, empty_database: str, monkeypatch: pytest.MonkeyPatch) -> Callable[[], Any]:
    """Run the scheduled task as the worker does, against the test database."""

    @asynccontextmanager
    async def client() -> AsyncGenerator[AsyncClient, None]:
        async with jira.client() as connection:
            yield connection

    monkeypatch.setattr(settings, "db_name", empty_database)
    monkeypatch.setattr(tasks, "jira_connection", client)
    return lambda: asyncio.to_thread(tasks.poll_jira_projects)


async def test_polling_downloads_tickets_once_per_interval(
    migrated_client: AsyncClient,
    admin: Headers,
    monitor: Any,
    jira: FakeJira,
    poll: Any,
    empty_database: str,
) -> None:
    await monitor("DM")
    await monitor("OFF", pollingEnabled=False)
    jira.issues["DM"] = [issue("DM-1", "Story")]

    await poll()
    await poll()

    assert list(await tickets(migrated_client, admin)) == ["DM-1"]
    assert [s["jql"] for s in jira.searches] == ['project = "DM" ORDER BY updated DESC']

    with connect(empty_database) as database:
        database.execute(
            "UPDATE app_configs SET value = jsonb_set(value, '{lastRunAt}',"
            " to_jsonb(now() - interval '16 minutes')) WHERE key = 'jira_polling_state'"
        )
        database.execute(
            "UPDATE jira_projects SET last_synced_at = now() - interval '16 minutes'"
        )
    await poll()

    jql = jira.searches[1]["jql"]
    assert re.fullmatch(r'project = "DM" AND updated >= "-1[789]m" ORDER BY updated DESC', jql)


async def test_a_poll_does_not_start_while_another_runs(
    monitor: Any, jira: FakeJira, poll: Any, empty_database: str
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Story")]

    def next_tick_after_the_interval() -> None:
        jira.during_search = lambda: None
        with connect(empty_database) as database:
            database.execute(
                "UPDATE app_configs SET value = jsonb_set(value, '{lastRunAt}',"
                " to_jsonb(now() - interval '1 hour')) WHERE key = 'jira_polling_state'"
            )
        worker = threading.Thread(target=tasks.poll_jira_projects)
        worker.start()
        worker.join()

    jira.during_search = next_tick_after_the_interval

    await poll()

    assert len(jira.searches) == 1


async def test_admin_changes_the_polling_frequency(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira, poll: Any
) -> None:
    await monitor("DM")
    before = await migrated_client.get(f"{API}/polling", headers=admin)
    assert before.json() == {"intervalMinutes": 15, "lastRunAt": None, "errors": []}

    changed = await migrated_client.put(
        f"{API}/polling", headers=admin, json={"intervalMinutes": 0}
    )
    await poll()

    assert changed.json()["intervalMinutes"] == 0
    assert jira.searches == []
    audit = (await migrated_client.get("/api/v1/audit/logs", headers=admin)).text
    assert "jira_polling" in audit


async def test_polling_reports_what_failed(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, poll: Any
) -> None:
    await monitor("GONE")

    await poll()

    state = (await migrated_client.get(f"{API}/polling", headers=admin)).json()
    assert state["lastRunAt"]
    assert state["errors"] == [
        {
            "projectKey": "GONE",
            "error": "The Jira service account cannot see this project (HTTP 404)",
        }
    ]


@pytest.mark.parametrize(("role", "minutes", "expected"), [("qa_lead", 30, 403), ("admin", 7, 422)])
async def test_polling_frequency_is_refused(
    migrated_client: AsyncClient, sign_in: SignIn, role: str, minutes: int, expected: int
) -> None:
    headers = await sign_in("lee", role)

    response = await migrated_client.put(
        f"{API}/polling", headers=headers, json={"intervalMinutes": minutes}
    )

    assert response.status_code == expected


async def resync(client: AsyncClient, headers: Headers, *ids: str) -> dict[str, Any]:
    response = await client.post(
        f"{API}/projects/resync", headers=headers, json={"ticketIds": list(ids)}
    )
    assert response.status_code == 200, response.text
    result: dict[str, Any] = response.json()
    return result


async def test_resync_downloads_only_the_chosen_tickets(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM", triggerStatuses=["To Do"])
    jira.issues["DM"] = [issue(f"DM-{n}", f"Story {n}") for n in range(1, 4)]
    await sync(migrated_client, admin)
    before = await tickets(migrated_client, admin)
    project = (await migrated_client.get(f"{API}/projects", headers=admin)).json()[0]
    # DM-1 no longer passes the project's filters. The person still asked for it.
    jira.issues["DM"] = [
        issue("DM-1", "New title", status={"name": "Done"}),
        issue("DM-2", "Story 2"),
        issue("DM-3", "Another title"),
    ]

    result = await resync(migrated_client, admin, before["DM-1"]["id"], before["DM-2"]["id"])

    assert result == {"synced": 1, "projects": ["DM"], "errors": []}
    assert jira.fetches[0]["issueIdsOrKeys"] == ["DM-1", "DM-2"]
    after = await tickets(migrated_client, admin)
    assert {key: after[key]["summary"] for key in after} == {
        "DM-1": "New title",
        "DM-2": "Story 2",
        "DM-3": "Story 3",
    }
    # Otherwise the next poll would skip what changed in the other tickets
    synced = (await migrated_client.get(f"{API}/projects", headers=admin)).json()[0]
    assert synced["lastSyncedAt"] == project["lastSyncedAt"]


async def test_resync_names_the_tickets_that_jira_does_not_return(
    migrated_client: AsyncClient, admin: Headers, monitor: Any, jira: FakeJira
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue(f"DM-{n}", f"Story {n}") for n in range(1, 4)]
    await sync(migrated_client, admin)
    saved = await tickets(migrated_client, admin)
    jira.issues = {"DM": [issue("DM-1", "New title")], "OPS": [issue("OPS-7", "Story 3")]}
    jira.moved["DM-3"] = "OPS-7"

    result = await resync(migrated_client, admin, *(ticket["id"] for ticket in saved.values()))

    assert result["synced"] == 1
    assert result["errors"] == [
        {
            "projectKey": "DM",
            "error": "Jira did not return DM-2, DM-3. "
            "They are deleted, moved, or hidden from the service account.",
        }
    ]
    assert sorted(await tickets(migrated_client, admin)) == ["DM-1", "DM-2", "DM-3"]


async def test_resync_of_an_unknown_ticket_is_refused(
    migrated_client: AsyncClient, admin: Headers, jira: FakeJira
) -> None:
    response = await migrated_client.post(
        f"{API}/projects/resync", headers=admin, json={"ticketIds": [str(uuid4())]}
    )

    assert response.status_code == 404
    assert jira.fetches == []


async def test_testers_cannot_resync(migrated_client: AsyncClient, sign_in: SignIn) -> None:
    headers = await sign_in("tess", "qa_tester")

    response = await migrated_client.post(
        f"{API}/projects/resync", headers=headers, json={"ticketIds": [str(uuid4())]}
    )

    assert response.status_code == 403
