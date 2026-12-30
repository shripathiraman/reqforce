"""The contract is `frontend/src/types/hitl.types.ts` and the legacy hitl.service.ts."""

from __future__ import annotations

from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn, connect

URL = "/api/v1/hitl"
TENANT = UUID("00000000-0000-0000-0000-000000000001")


@pytest.fixture
async def lead(
    migrated_client: AsyncClient, empty_database: str, sign_in: SignIn
) -> dict[str, str]:
    """Ada, who has one review in each state, next to Bob's pending one and another tenant's."""
    headers = await sign_in("Ada", "qa_lead")
    with connect(empty_database) as database:
        row = database.execute("SELECT id FROM users WHERE email = 'ada@example.com'").fetchone()
        assert row
        ada, bob = row[0], uuid4()
        for tenant, person, status, title, hours in (
            (TENANT, ada, "pending", "Mine", None),
            (TENANT, ada, "resolved", "Quick", 1),
            (TENANT, ada, "resolved", "Slow", 4),
            (TENANT, ada, "expired", "Late", None),
            (TENANT, bob, "pending", "Bob's", None),
            (uuid4(), ada, "pending", "Other tenant", None),
        ):
            database.execute(
                "INSERT INTO hitl_reviews (tenant_id, workflow_state_id, jira_ticket_id,"
                " assigned_to, status, requirement_snapshot, created_at, decided_at)"
                " VALUES (%s, %s, %s, %s, %s, jsonb_build_object('title', %s::text),"
                " '2026-01-01 10:00', timestamptz '2026-01-01 10:00+00' + %s * interval '1 hour')",
                (tenant, uuid4(), uuid4(), person, status, title, hours),
            )
    return headers


async def titles(client: AsyncClient, path: str, headers: dict[str, str]) -> list[str]:
    response = await client.get(f"{URL}{path}", headers=headers)
    assert response.status_code == 200, response.text
    return sorted(r["requirementSnapshot"]["title"] for r in response.json())


async def test_the_counters_cover_every_state(
    migrated_client: AsyncClient, lead: dict[str, str]
) -> None:
    stats = await migrated_client.get(f"{URL}/stats", headers=lead)

    assert stats.json() == {"pending": 2, "resolved": 2, "expired": 1, "avgResolutionHours": 2.5}


async def test_my_tasks_are_the_pending_ones(
    migrated_client: AsyncClient, lead: dict[str, str]
) -> None:
    assert await titles(migrated_client, "/tasks", lead) == ["Mine"]


async def test_all_tasks_can_be_filtered_by_status(
    migrated_client: AsyncClient, lead: dict[str, str]
) -> None:
    assert await titles(migrated_client, "/tasks/all?status=resolved", lead) == ["Quick", "Slow"]
    assert len(await titles(migrated_client, "/tasks/all", lead)) == 5
