from __future__ import annotations

from httpx import AsyncClient
from tests.conftest import SignIn, connect

Headers = dict[str, str]


async def add_project(client: AsyncClient, admin: Headers, key: str) -> str:
    response = await client.post(
        "/api/v1/jira/projects",
        headers=admin,
        json={"projectKey": key, "projectName": f"{key} project"},
    )
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def add_ticket(database_name: str, project_id: str, key: str) -> str:
    """Jira sync is a stub, so nothing in the API creates tickets yet."""
    with connect(database_name) as database:
        row = database.execute(
            "INSERT INTO jira_tickets (jira_key, jira_id, project_id, summary)"
            " VALUES (%s, %s, %s, 'A ticket') RETURNING id",
            (key, key, project_id),
        ).fetchone()
    assert row is not None
    return str(row[0])


async def user_id(client: AsyncClient, headers: Headers) -> str:
    return str((await client.get("/api/v1/auth/me", headers=headers)).json()["id"])


async def test_a_tester_lists_only_assigned_projects(
    migrated_client: AsyncClient, sign_in: SignIn
) -> None:
    admin = await sign_in("ada", "admin")
    tester = await sign_in("tess", "qa_tester")
    await add_project(migrated_client, admin, "MINE")
    await add_project(migrated_client, admin, "OTHER")
    await migrated_client.patch(
        "/api/v1/jira/projects/MINE",
        headers=admin,
        json={"memberIds": [await user_id(migrated_client, tester)]},
    )

    response = await migrated_client.get("/api/v1/jira/projects", headers=tester)

    assert [p["projectKey"] for p in response.json()] == ["MINE"]


async def test_a_tester_sees_only_tickets_of_assigned_projects(
    migrated_client: AsyncClient, sign_in: SignIn, empty_database: str
) -> None:
    admin = await sign_in("ada", "admin")
    tester = await sign_in("tess", "qa_tester")
    mine = add_ticket(empty_database, await add_project(migrated_client, admin, "MINE"), "MINE-1")
    other = add_ticket(
        empty_database, await add_project(migrated_client, admin, "OTHER"), "OTHER-1"
    )
    await migrated_client.patch(
        "/api/v1/jira/projects/MINE",
        headers=admin,
        json={"memberIds": [await user_id(migrated_client, tester)]},
    )

    tickets = await migrated_client.get("/api/v1/jira/tickets", headers=tester)
    stats = await migrated_client.get("/api/v1/jira/tickets/stats", headers=tester)

    assert [t["jiraKey"] for t in tickets.json()["data"]] == ["MINE-1"]
    assert tickets.json()["pagination"]["total"] == 1
    assert stats.json()["total"] == 1
    for ticket, expected in ((mine, 200), (other, 404)):
        url = f"/api/v1/jira/tickets/{ticket}"
        assert (await migrated_client.get(url, headers=tester)).status_code == expected
        change = await migrated_client.patch(url, headers=tester, json={"module": "Login"})
        assert change.status_code == expected
        for action in ("cancel", "reprocess", "requeue"):
            response = await migrated_client.post(f"{url}/{action}", headers=tester)
            # Some actions need another status of the ticket, which is a 400
            assert (response.status_code == 404) == (expected == 404), action


async def test_a_qa_lead_sees_every_project_and_ticket(
    migrated_client: AsyncClient, sign_in: SignIn, empty_database: str
) -> None:
    admin = await sign_in("ada", "admin")
    lead = await sign_in("lee", "qa_lead")
    add_ticket(empty_database, await add_project(migrated_client, admin, "TES"), "TES-1")

    projects = await migrated_client.get("/api/v1/jira/projects", headers=lead)
    tickets = await migrated_client.get("/api/v1/jira/tickets", headers=lead)

    assert [p["projectKey"] for p in projects.json()] == ["TES"]
    assert [t["jiraKey"] for t in tickets.json()["data"]] == ["TES-1"]
