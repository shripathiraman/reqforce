"""Expected values come from `getSummary` and `getTickets` in the legacy coverage.service.ts."""

from __future__ import annotations

import json
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import connect


@pytest.fixture
async def auth(migrated_client: AsyncClient) -> dict[str, str]:
    session = await migrated_client.post(
        "/api/v1/auth/register",
        json={"name": "Ada", "email": "ada@example.com", "password": "Correct-horse-1"},
    )
    return {"Authorization": f"Bearer {session.json()['accessToken']}"}


def add_ticket(
    database: str, key: str, *, module: str | None, criteria: object, test_cases: int
) -> UUID:
    ticket_id = uuid4()
    with connect(database) as connection:
        connection.execute(
            "INSERT INTO jira_tickets"
            " (id, jira_key, jira_id, project_id, summary, priority, module, acceptance_criteria)"
            " VALUES (%s, %s, %s, %s, %s, 'High', %s, %s)",
            (ticket_id, key, key, uuid4(), f"Title of {key}", module, json.dumps(criteria)),
        )
        for number in range(test_cases):
            connection.execute(
                "INSERT INTO test_cases (ticket_id, title, type) VALUES (%s, %s, 'positive')",
                (ticket_id, f"{key} test {number}"),
            )
    return ticket_id


async def test_ticket_coverage_compares_test_cases_with_acceptance_criteria(
    migrated_client: AsyncClient, empty_database: str, auth: dict[str, str]
) -> None:
    add_ticket(empty_database, "REQ-1", module="Login", criteria=["a", "b"], test_cases=3)
    add_ticket(empty_database, "REQ-2", module="Login", criteria=["a", "b"], test_cases=1)
    # Without a list of criteria, five test cases are expected
    add_ticket(empty_database, "REQ-3", module=None, criteria=None, test_cases=0)
    add_ticket(empty_database, "REQ-4", module=None, criteria="As text", test_cases=4)
    add_ticket(empty_database, "REQ-5", module=None, criteria=[], test_cases=1)

    response = await migrated_client.get("/api/v1/coverage/tickets", headers=auth)

    assert response.status_code == 200
    assert response.json()[0] == {
        "ticketId": "REQ-1",
        "title": "Title of REQ-1",
        "module": "Login",
        "priority": "High",
        "testCount": 3,
        "expectedCount": 2,
        "score": 100,
        "status": "covered",
        "gaps": None,
    }
    assert [
        (t["ticketId"], t["testCount"], t["expectedCount"], t["score"], t["status"])
        for t in response.json()[1:]
    ] == [
        ("REQ-2", 1, 2, 50, "partial"),
        ("REQ-3", 0, 5, 0, "missing"),
        ("REQ-4", 4, 5, 80, "covered"),
        ("REQ-5", 1, 5, 20, "partial"),
    ]


async def test_summary_groups_tickets_by_module(
    migrated_client: AsyncClient, empty_database: str, auth: dict[str, str]
) -> None:
    add_ticket(empty_database, "REQ-1", module="Login", criteria=["a", "b"], test_cases=2)
    add_ticket(empty_database, "REQ-2", module="Login", criteria=["a", "b"], test_cases=1)
    add_ticket(empty_database, "REQ-3", module="Login", criteria=["a", "b"], test_cases=0)
    add_ticket(empty_database, "REQ-4", module="Login", criteria=["a", "b"], test_cases=0)
    add_ticket(empty_database, "REQ-5", module=None, criteria=None, test_cases=0)

    response = await migrated_client.get("/api/v1/coverage/summary", headers=auth)

    assert response.status_code == 200
    # (100 + 50 + 0 + 0) / 4 is 37.5, which the legacy backend rounds up
    assert response.json() == {
        "modules": [
            {
                "name": "Login",
                "totalTickets": 4,
                "coveredCount": 1,
                "partialCount": 1,
                "missingCount": 2,
                "score": 38,
            },
            {
                "name": "Unassigned",
                "totalTickets": 1,
                "coveredCount": 0,
                "partialCount": 0,
                "missingCount": 1,
                "score": 0,
            },
        ]
    }


async def test_coverage_is_empty_without_tickets(
    migrated_client: AsyncClient, auth: dict[str, str]
) -> None:
    summary = await migrated_client.get("/api/v1/coverage/summary", headers=auth)
    tickets = await migrated_client.get("/api/v1/coverage/tickets", headers=auth)

    assert summary.json() == {"modules": []}
    assert tickets.json() == []
