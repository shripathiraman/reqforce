"""Expected values come from docs/specs/quality-rules.md, for the 7 checks of a new installation."""

from __future__ import annotations

import json
import time
from collections.abc import AsyncGenerator, Awaitable, Callable, Iterator
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient, MockTransport, Response
from src.main import app
from src.pipeline.requirement_scoring.configurable import RULES, evaluate_rules
from src.platform.settings.llm import get_llm_http_client
from tests.conftest import SignIn, connect
from tests.fake_llm import GROQ, OPENAI, Execute, Provider, answer, configure, refusal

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
        "title": {"score": 2, "max": 2, "notes": "All checks are met"},
        "businessValue": {"score": 1, "max": 1, "notes": "All checks are met"},
        "acceptanceCriteria": {
            "score": 2,
            "max": 3,
            "notes": "Not met: Covers what happens when something goes wrong",
        },
        "clarityConstraints": {
            "score": 0,
            "max": 1,
            "notes": "Not met: Names a limit, such as speed or security",
        },
    }
    assert body["requirementEvaluation"]["improvements"] == [
        "Not met: Covers what happens when something goes wrong",
        "Not met: Names a limit, such as speed or security",
    ]
    # The page shows an "LLM Confidence" row for any value it receives, null included.
    assert not {"llmAdjustment", "confidence"} & body["requirementEvaluation"].keys()
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()
    assert stored == body


@pytest.mark.parametrize(
    ("summary", "description"), [(STORY, None), ("Log in", STORY)], ids=["title", "description"]
)
async def test_the_user_story_may_be_in_the_title_or_the_description(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    summary: str,
    description: str | None,
) -> None:
    ticket = add_ticket(empty_database, summary, description)

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    met = [c["name"] for c in body["requirementEvaluation"]["checks"] if c["met"]]
    assert met == ["Says who it is for", "Says why they want it"]


async def test_a_trivial_ticket_scores_low(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, "Login", "Users need the page", ["It works"])

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert (body["requirementScore"], body["requirementScoreLabel"]) == (1, "Poor")
    assert len(body["requirementEvaluation"]["improvements"]) == 6


async def test_a_simulation_scores_the_draft_and_saves_nothing(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    ticket = add_ticket(empty_database, STORY)

    simulated = await migrated_client.post(
        f"{URL}/{ticket}/simulate",
        json={"descriptionOverride": "Saves 5 minutes a day"},
        headers=lead,
    )

    # 3 of 7 checks
    assert simulated.json()["requirementScore"] == 4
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
        "max": 0,
        "notes": "Could not evaluate",
    }


def review(**changes: Any) -> Response:
    fields = {
        "adjustment": 1,
        "confidence": 80,
        "reasoning": "r",
        "improvements": [],
        "improvementStrategy": "QUICK_FIX",
    }
    return answer(json.dumps({**fields, **changes}))


async def test_a_batch_is_scored_by_the_worker(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    provider: Provider,
    run_jobs: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    configure(execute)
    provider.answers[GROQ] = [review()]

    batch = await migrated_client.post(
        f"{URL}/batch", json={"ticketIds": [str(ticket)]}, headers=lead
    )
    assert await run_jobs() == ["rescore_ticket"]

    assert batch.json() == {"accepted": True, "count": 1}
    stored = (await migrated_client.get(f"{URL}/{ticket}", headers=lead)).json()
    # 2 of 7 checks is 3. 3 x 0.5 + 4 x 0.5 is 3.5, and half rounds up
    assert stored["requirementScore"] == 4
    assert execute("SELECT status::text FROM jira_tickets") == [("new",)]


@pytest.mark.parametrize(
    ("failures", "score", "reason"),
    [
        (1, 4, None),
        # The old score stays
        (3, 7, "The AI call failed. Groq refused the API key. OpenAI refused the API key."),
    ],
)
async def test_a_failed_batch_score_is_tried_three_times(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    provider: Provider,
    run_jobs: Any,
    failures: int,
    score: int,
    reason: str | None,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    execute("UPDATE jira_tickets SET status = 'rejected', requirement_score = 7")
    configure(execute)
    provider.answers = {
        GROQ: [refusal(401)] * failures + [review()],
        OPENAI: [refusal(401)] * failures,
    }

    await migrated_client.post(f"{URL}/batch", json={"ticketIds": [str(ticket)]}, headers=lead)
    await run_jobs()

    assert execute("SELECT status::text, requirement_score, last_error FROM jira_tickets") == [
        ("rejected", score, reason)
    ]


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

    assert response.json()["requirementEvaluation"]["breakdown"]["businessValue"]["max"] == 1
    assert time.monotonic() - started < 2


# ── With AI ──────────────────────────────────────────────────────────


@pytest.fixture
def ai(migrated_client: AsyncClient, provider: Provider, execute: Execute) -> Iterator[Provider]:
    async def http() -> AsyncGenerator[AsyncClient, None]:
        async with AsyncClient(transport=MockTransport(provider)) as client:
            yield client

    configure(execute)
    app.dependency_overrides[get_llm_http_client] = http
    yield provider
    del app.dependency_overrides[get_llm_http_client]


@pytest.mark.parametrize(
    ("before", "is_parsed", "after"),
    [
        ("review_required", True, "rejected"),
        ("generated", True, "generated"),
        ("ready_for_parsing", False, "ready_for_parsing"),
    ],
)
async def test_a_click_scores_with_ai_and_moves_only_a_parsed_ticket_without_test_cases(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    ai: Provider,
    before: str,
    is_parsed: bool,
    after: str,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    execute(
        "UPDATE jira_tickets SET status = %s, parsed_fields = %s",
        before,
        json.dumps({"constraints": []}) if is_parsed else None,
    )
    ai.answers[GROQ] = [review(adjustment=-1, confidence=95)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    # 3 x 0.5 + 2 x 0.5 is 2.5, and half rounds the way that the AI wants
    assert body["requirementScore"] == 2
    assert body["requirementEvaluation"]["llmAdjustment"] == -1
    assert execute("SELECT status::text FROM jira_tickets") == [(after,)]


async def test_a_simulation_asks_the_ai_about_the_draft(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], ai: Provider
) -> None:
    ticket = add_ticket(empty_database, STORY, "Old text")
    ai.answers[GROQ] = [review()]

    await migrated_client.post(
        f"{URL}/{ticket}/simulate", json={"descriptionOverride": "New text"}, headers=lead
    )

    prompt = ai.body()["messages"][1]["content"]
    assert "<description>New text</description>" in prompt
    assert "Old text" not in prompt


# ── The scoring config of a project ──────────────────────────────────


@pytest.fixture
async def save_config(
    migrated_client: AsyncClient, sign_in: SignIn, execute: Execute
) -> Callable[..., Awaitable[None]]:
    """Save a config for the only project, as the admin page does."""
    admin = await sign_in("Root", "admin")

    async def run(template: str = "Gaming", **changes: Any) -> None:
        [(project_id,)] = execute("SELECT id FROM jira_projects")
        [(template_id,)] = execute("SELECT id FROM scoring_templates WHERE name = %s", template)
        response = await migrated_client.post(
            f"/api/v1/projects/{project_id}/scoring-config",
            json={"templateId": str(template_id), **changes},
            headers=admin,
        )
        assert response.status_code == 201, response.text

    return run


async def test_the_rules_of_the_template_and_its_parent_apply(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    save_config: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY, criteria=["One", "An edge case", "Three"])
    await save_config(
        promptOverrideTags=["tag-gaming-performance"],
        llmModel="openai/gpt-oss-120b",
        llmMaxTokens=700,
        llmConfidenceThreshold=85,
    )
    ai.answers[GROQ] = [review(confidence=84)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    # Standard: who, why, criteria, 3 criteria. Gaming: "edge". That is 5 of 11 checks.
    evaluation = body["requirementEvaluation"]
    assert (evaluation["rulesScore"], body["requirementScore"]) == (4, 4)
    assert evaluation["breakdown"]["title"]["score"] == 2
    assert evaluation["breakdown"]["title"]["max"] == 2
    assert evaluation["hitlRequired"] is True
    assert evaluation["provenance"]["rules"].startswith("config version ")
    assert evaluation["provenance"]["prompt"] == "template: Gaming"
    request = ai.body()
    assert (request["model"], request["max_completion_tokens"]) == ("openai/gpt-oss-120b", 1724)
    system = request["messages"][0]["content"]
    assert "video game development quality" in system
    # The template adds to the common instructions
    assert "Can a tester say pass or fail" in system
    assert "Performance evaluation: deduct 1 point" in system


async def test_the_projects_own_rules_prompt_weights_and_limits_win(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    ai: Provider,
    save_config: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    execute("UPDATE jira_tickets SET status = 'rejected', parsed_fields = '{\"title\": \"t\"}'")
    met = {"field": "title", "operator": "contains", "value": "log in"}
    missed = {"field": "title", "operator": "contains", "value": "pay"}
    await save_config(
        ruleOverrides=[
            {"id": "a", "name": "A", "points": 4, "enabled": True, "condition": met},
            {"id": "b", "name": "B", "points": 1, "enabled": True, "condition": missed},
        ],
        customPrompt="Judge it like a pirate",
        ruleEngineWeight=0,
        llmAdjustmentWeight=1,
        thresholdBlocker=2,
        thresholdRefinement=5,
    )
    ai.answers[GROQ] = [review()]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert (body["requirementEvaluation"]["rulesScore"], body["requirementScore"]) == (5, 6)
    assert ai.body()["messages"][0]["content"].startswith("Judge it like a pirate")
    assert execute("SELECT status::text FROM jira_tickets") == [("generation_queued",)]


async def test_an_inactive_config_does_not_apply(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], save_config: Any
) -> None:
    ticket = add_ticket(empty_database, STORY)
    await save_config(ruleOverrides=[], isActive=False)

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    # The company standard: 2 of 7 checks
    assert body["requirementScore"] == 3


async def test_rules_that_cannot_be_read_are_reported(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], save_config: Any
) -> None:
    ticket = add_ticket(empty_database, STORY)
    await save_config(ruleOverrides=[{"name": "no id"}])

    response = await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    assert response.status_code == 409
    assert "scoring rules of this project" in response.json()["message"]


@pytest.mark.parametrize(
    ("tests", "join", "fires"),
    [
        ([("title", "equals", "LOG IN")], None, True),
        ([("title", "startsWith", "log")], None, True),
        ([("title", "endsWith", "log")], None, False),
        ([("title", "isEmpty", "")], None, False),
        ([("description", "isNotEmpty", "")], None, True),
        ([("businessValue", "greaterThan", "4")], None, True),
        ([("businessValue", "lessThan", "many")], None, False),
        ([("acceptanceCriteria", "equals", "2")], None, True),
        ([("acceptanceCriteria", "greaterThan", "2")], None, False),
        ([("acceptanceCriteria", "lessThan", "3")], None, True),
        ([("acceptanceCriteria", "contains", "FAILS")], None, True),
        ([("constraints", "isEmpty", "")], None, True),
        ([("constraints", "isNotEmpty", "")], None, False),
        ([("title", "unknown", "x")], None, False),
        ([("title", "contains", "log"), ("title", "contains", "x")], "AND", False),
        ([("title", "contains", "log"), ("title", "contains", "x")], "OR", True),
    ],
)
def test_a_rule_fires_when_its_conditions_match(
    tests: list[tuple[str, str, str]], join: str | None, fires: bool
) -> None:
    conditions = [{"field": f, "operator": o, "value": v} for f, o, v in tests]
    rules = RULES.validate_python(
        [{"id": "r", "name": "R", "conditions": conditions, "logicJoin": join}]
    )

    result = evaluate_rules(rules, "Log in", "5", ["It works", " ", "It fails"], [])

    assert result.total_score == (9 if fires else 0)
    assert result.improvements == ([] if fires else ["Not met: R"])
