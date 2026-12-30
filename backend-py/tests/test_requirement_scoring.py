"""Expected values come from the legacy requirement-scoring-rule-engine.ts."""

from __future__ import annotations

import json
import time
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn, connect

URL = "/api/v1/requirement-scoring"
STORY = "As a tester, I want to log in, so that I can see my tickets"


@pytest.fixture
async def lead(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "qa_lead")


def add_ticket(
    database: str,
    summary: str = "Login",
    description: str | None = None,
    criteria: object = None,
    evaluation: object = None,
) -> UUID:
    ticket_id, project_id = uuid4(), uuid4()
    with connect(database) as connection:
        connection.execute(
            "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
            " VALUES (%s, 'DM', 'Demo', %s)",
            (project_id, uuid4()),
        )
        connection.execute(
            "INSERT INTO jira_tickets (id, jira_key, jira_id, project_id, summary, description,"
            " acceptance_criteria, requirement_evaluation, requirement_score,"
            " requirement_score_pct) VALUES (%s, 'DM-1', '1', %s, %s, %s, %s, %s, %s, %s)",
            (
                ticket_id,
                project_id,
                summary,
                description,
                json.dumps(criteria),
                json.dumps(evaluation) if evaluation else None,
                9 if evaluation else None,
                100 if evaluation else None,
            ),
        )
    return ticket_id


async def test_scoring_rates_each_part_of_the_requirement(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(
        empty_database, STORY, "Reduce login time by 20%", ["a", "b", "c", " ", "d", "e"]
    )

    response = await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    assert response.status_code == 200, response.text
    body = response.json()
    assert (body["requirementScore"], body["requirementScorePct"]) == (6, 67)
    assert body["requirementScoreLabel"] == "Needs Improvement"
    assert body["requirementEvaluation"]["breakdown"] == {
        "title": {"score": 1, "max": 1, "notes": 'Follows "As a…I want…so that" format'},
        "businessValue": {
            "score": 2,
            "max": 2,
            "notes": "Business value is explicit and quantified",
        },
        "acceptanceCriteria": {
            "score": 3,
            "max": 3,
            "notes": "5 ACs — comprehensive coverage",
        },
        "clarityConstraints": {"score": 0, "max": 3, "notes": "No constraints provided"},
    }
    assert body["requirementEvaluation"]["improvements"] == [
        "Define technical constraints: performance targets, security scope, data limits"
    ]
    # The page shows an "LLM Confidence" row for any value it receives, null included.
    assert not {"llmAdjustment", "confidence"} & body["requirementEvaluation"].keys()
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()
    assert stored == body


async def test_a_trivial_ticket_scores_low(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, "Login", "Users need the page", ["It works"])

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert (body["requirementScore"], body["requirementScoreLabel"]) == (2, "Poor")
    assert len(body["requirementEvaluation"]["improvements"]) == 4


async def test_a_simulation_scores_the_draft_and_saves_nothing(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, STORY)

    simulated = await migrated_client.post(
        f"{URL}/{ticket}/simulate",
        json={"descriptionOverride": "Saves 5 minutes a day"},
        headers=lead,
    )

    assert simulated.json()["requirementScore"] == 3
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()
    assert (stored["requirementScoreLabel"], stored.get("requirementScoredAt")) == (
        "Unscored",
        None,
    )


async def test_a_score_in_the_old_format_does_not_break_the_ticket_page(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    old = {"score": 9, "maxScore": 9, "scorePct": 100, "strategy": "READY", "checks": []}
    ticket = add_ticket(empty_database, evaluation=old)

    page = (await migrated_client.get(f"/api/v1/jira/tickets/{ticket}", headers=lead)).json()
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()

    assert page["requirementEvaluation"] is None
    assert stored["requirementEvaluation"]["breakdown"]["title"] == {
        "score": 0,
        "max": 1,
        "notes": "Could not evaluate",
    }


async def test_a_batch_is_scored(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, STORY)

    batch = await migrated_client.post(
        f"{URL}/batch", json={"ticketIds": [str(ticket)]}, headers=lead
    )

    assert batch.json() == {"accepted": True, "count": 1}
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()
    assert stored["requirementScore"] == 1


async def test_a_ticket_of_another_project_cannot_be_scored(
    migrated_client: AsyncClient, empty_database: str, sign_in: SignIn
) -> None:
    ticket = add_ticket(empty_database)
    tester = await sign_in("Bob", "qa_tester")

    response = await migrated_client.post(f"{URL}/{ticket}/score", headers=tester)

    assert response.status_code == 404


async def test_a_very_long_number_does_not_block_the_api(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, STORY, criteria=["It works"])

    started = time.monotonic()
    response = await migrated_client.post(
        f"{URL}/{ticket}/simulate", json={"descriptionOverride": "9" * 20_000}, headers=lead
    )

    assert response.json()["requirementEvaluation"]["breakdown"]["businessValue"]["score"] == 1
    assert time.monotonic() - started < 2
