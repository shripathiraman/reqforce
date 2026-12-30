"""The scoring config of a project: try out rules, and go back to an earlier version."""

from __future__ import annotations

import json
from typing import Any
from uuid import uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn
from tests.fake_llm import Execute

PROJECT = uuid4()
URL = f"/api/v1/projects/{PROJECT}/scoring-config"

HAS_CRITERIA = {
    "id": "r1",
    "name": "Has criteria",
    "enabled": True,
    "points": 4,
    "condition": {"field": "acceptanceCriteria", "operator": "greaterThan", "value": "1"},
}
IS_STORY = {
    "id": "r2",
    "name": "Is a story",
    "enabled": True,
    "points": 3,
    "conditions": [
        {"field": "title", "operator": "contains", "value": "as a"},
        {"field": "title", "operator": "contains", "value": "so that"},
    ],
    "logicJoin": "AND",
}


@pytest.fixture
async def admin(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("ada", "admin")


@pytest.fixture
def scored(migrated_client: AsyncClient, execute: Execute) -> Any:
    execute(
        "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
        " VALUES (%s, 'DM', 'Demo', %s)",
        PROJECT,
        uuid4(),
    )

    def add(key: str, summary: str, criteria: list[str], score: int | None, **found: Any) -> None:
        execute(
            "INSERT INTO jira_tickets (jira_key, jira_id, project_id, summary,"
            " acceptance_criteria, requirement_score, requirement_evaluation, requirement_scored_at)"
            " VALUES (%s, %s, %s, %s, %s, %s, %s, now() - %s * interval '1 day')",
            key,
            key,
            PROJECT,
            summary,
            json.dumps(criteria),
            score,
            json.dumps(found) if found else None,
            int(key.split("-")[1]),
        )

    return add


async def test_a_dry_run_applies_the_conditions_and_compares_rules_with_rules(
    migrated_client: AsyncClient, admin: dict[str, str], scored: Any, execute: Execute
) -> None:
    # The AI raised the score of DM-1 from 6 to 7. The dry run leaves the AI out of both sides.
    scored("DM-1", "As a user I log in so that I see tickets", ["a", "b"], 7, rulesScore=6)
    scored("DM-2", "Login", [], 2)
    scored("DM-3", "Never scored", ["a", "b"], None)

    response = await migrated_client.post(
        f"{URL}/test", headers=admin, json={"rules": [HAS_CRITERIA, IS_STORY]}
    )

    assert response.status_code == 200, response.text
    assert response.json() == [
        {
            "ticketKey": "DM-1",
            "summary": "As a user I log in so that I see tickets",
            "currentScore": 6,
            "proposedScore": 7,
            "delta": 1,
            "firedRules": ["Has criteria (+4)", "Is a story (+3)"],
        },
        {
            "ticketKey": "DM-2",
            "summary": "Login",
            "currentScore": 2,
            "proposedScore": 0,
            "delta": -2,
            "firedRules": [],
        },
    ]
    assert execute("SELECT requirement_score FROM jira_tickets WHERE jira_key = 'DM-1'") == [(7,)]


async def test_a_dry_run_takes_the_tickets_that_were_scored_last(
    migrated_client: AsyncClient, admin: dict[str, str], scored: Any
) -> None:
    for number in (3, 1, 2):
        scored(f"DM-{number}", "Login", [], 5)

    response = await migrated_client.post(
        f"{URL}/test", headers=admin, json={"rules": [HAS_CRITERIA], "limit": 2}
    )

    assert [result["ticketKey"] for result in response.json()] == ["DM-1", "DM-2"]


async def test_a_rule_that_cannot_be_read_is_refused(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    response = await migrated_client.post(
        f"{URL}/test", headers=admin, json={"rules": [{"id": "r1", "name": "No points"}]}
    )

    assert response.status_code == 422


async def test_history_numbers_the_versions(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    config = {"templateId": str(uuid4()), "thresholdBlocker": 3}
    await migrated_client.post(URL, headers=admin, json=config)
    await migrated_client.put(URL, headers=admin, json={**config, "thresholdBlocker": 4})
    history = (await migrated_client.get(f"{URL}/history", headers=admin)).json()

    assert [(v["versionNumber"], v["isCurrent"]) for v in history] == [(2, True), (1, False)]
    first = history[1]
    one = await migrated_client.get(f"{URL}/versions/{first['id']}", headers=admin)
    assert one.json() == first
    restored = await migrated_client.post(
        f"{URL}/rollback", headers=admin, json={"versionId": first["id"]}
    )
    assert restored.json()["thresholdBlocker"] == 3
    latest = (await migrated_client.get(f"{URL}/history", headers=admin)).json()[0]
    assert (latest["versionNumber"], latest["changeSummary"]) == (3, "Rollback to version 1")
