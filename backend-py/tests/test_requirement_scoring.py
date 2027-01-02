"""Expected values come from docs/specs/quality-rules.md, for the 7 checks of a new installation."""

from __future__ import annotations

import json
import time
from collections.abc import AsyncGenerator, Iterator
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient, MockTransport, Response
from src import langfuse_client
from src.config import settings
from src.main import app
from src.pipeline.requirement_scoring.configurable import RULES, evaluate_rules
from src.platform.llm import tracing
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

    # The checks give 3, and the AI takes off 1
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


async def test_a_simulation_checks_the_criteria_and_constraints_in_the_draft(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], ai: Provider
) -> None:
    ticket = add_ticket(empty_database, STORY, criteria=["Old criterion"])
    ai.answers[GROQ] = [review(adjustment=0)]
    # As "Use this version" puts it in the box, with a criterion on several lines
    draft = (
        "Title: As a tester, I want to log in, so that I see my tickets\n\n"
        "Acceptance Criteria:\n"
        "1. Given a user\nWhen they log in\nThen they see their tickets\n"
        "2. A wrong password shows an error\n"
        "3. The page opens within 2 seconds\n\n"
        "Constraints:\n- Sign-in has a timeout"
    )

    body = (
        await migrated_client.post(
            f"{URL}/{ticket}/simulate", json={"descriptionOverride": draft}, headers=lead
        )
    ).json()

    checks = {c["name"]: c["met"] for c in body["requirementEvaluation"]["checks"]}
    assert checks["Has at least 3 acceptance criteria"] is True
    assert checks["Covers what happens when something goes wrong"] is True
    assert checks["Names a limit, such as speed or security"] is True
    prompt = ai.body()["messages"][1]["content"]
    assert "Old criterion" not in prompt
    assert "Given a user When they log in Then they see their tickets" in prompt
    assert "Sign-in has a timeout" in prompt


# ── What decides besides the checks ─────────────────────────────────


async def test_the_ai_is_told_every_check_and_what_to_do_with_it(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    ai: Provider,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    execute(
        "UPDATE scoring_templates SET rules = %s WHERE is_standard",
        json.dumps(
            [
                {
                    "id": "who",
                    "name": "Names the user",
                    "condition": {"field": "title", "operator": "contains", "value": "as a"},
                },
                {
                    "id": "fail",
                    "name": "Says what happens on failure",
                    "mustHave": True,
                    "logicJoin": "OR",
                    "conditions": [
                        {"field": "acceptanceCriteria", "operator": "contains", "value": "error"},
                        {"field": "acceptanceCriteria", "operator": "contains", "value": "fail"},
                    ],
                },
            ]
        ),
    )
    ai.answers[GROQ] = [review()]

    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    prompt = ai.body()["messages"][1]["content"]
    assert (
        "- MISSED, must have: Says what happens on failure "
        '(acceptance criteria contains "error" or acceptance criteria contains "fail")'
    ) in prompt
    assert '- met: Names the user (title contains "as a")' in prompt
    assert prompt.index("MISSED, must have") < prompt.index("- met:")
    assert "In revisedStory, meet every missed check, the must-have ones first" in prompt


async def test_the_ai_also_judges_overlap_limits_and_quality_needs(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], ai: Provider
) -> None:
    ticket = add_ticket(empty_database, STORY)
    ai.answers[GROQ] = [review()]

    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    system = ai.body()["messages"][0]["content"]
    assert "say the same thing" in system
    assert "at the limits" in system
    assert "speed, security and accessibility" in system


@pytest.fixture
def follow(migrated_client: AsyncClient, lead: dict[str, str], execute: Execute) -> Any:
    """Give the only project a rule set, as the Quality Rules page does."""

    async def run(rule_set: str) -> None:
        [(project_id,)] = execute("SELECT id FROM jira_projects")
        [(rule_set_id,)] = execute("SELECT id FROM scoring_templates WHERE name = %s", rule_set)
        response = await migrated_client.put(
            f"/api/v1/quality-rules/projects/{project_id}",
            json={"ruleSetId": str(rule_set_id)},
            headers=lead,
        )
        assert response.status_code == 204, response.text

    return run


async def test_the_checks_and_instructions_of_the_rule_set_apply(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    follow: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY, criteria=["One", "An edge case", "Three"])
    await follow("Gaming")
    ai.answers[GROQ] = [review(adjustment=0)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    # Standard: who, why, criteria, 3 criteria. Gaming: "edge". That is 5 of 11 checks.
    evaluation = body["requirementEvaluation"]
    assert (evaluation["rulesScore"], body["requirementScore"]) == (4, 4)
    assert evaluation["breakdown"]["title"] == {
        "score": 2,
        "max": 2,
        "notes": evaluation["breakdown"]["title"]["notes"],
    }
    assert evaluation["provenance"]["rules"].startswith("Company standard ")
    assert ", Gaming " in evaluation["provenance"]["rules"]
    assert evaluation["provenance"]["prompt"] == "rule set: Gaming"
    system = ai.body()["messages"][0]["content"]
    assert "These projects build video games" in system
    # The rule set adds to the common instructions
    assert "Can a tester say pass or fail" in system


async def test_what_a_project_once_had_of_its_own_does_not_count(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
    ai: Provider,
    follow: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    await follow("Gaming")
    execute(
        "UPDATE project_scoring_configs SET custom_prompt = 'Judge it like a pirate',"
        " rule_engine_weight = 0, llm_adjustment_weight = 1, llm_model = 'a-model',"
        " llm_max_tokens = 700, llm_confidence_threshold = 99,"
        " prompt_override_tags = '[\"tag-gaming-performance\"]'"
    )
    ai.answers[GROQ] = [review(adjustment=-2)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    evaluation = body["requirementEvaluation"]
    # 2 of 11 checks is 2, and the AI takes off 2
    assert (evaluation["rulesScore"], body["requirementScore"]) == (2, 0)
    assert evaluation["hitlRequired"] is False
    request = ai.body()
    assert request["model"] != "a-model"
    assert request["max_completion_tokens"] == 1200 + 1024
    system = request["messages"][0]["content"]
    assert "pirate" not in system
    assert "Performance evaluation" not in system


@pytest.mark.parametrize(("limit", "needs_person"), [(None, False), (81, True), (80, False)])
async def test_the_ai_settings_say_how_sure_the_ai_must_be(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    sign_in: SignIn,
    ai: Provider,
    limit: int | None,
    needs_person: bool,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    if limit:
        saved = await migrated_client.patch(
            "/api/v1/settings/llm",
            json={"requirementScoring": {"confidenceLimit": limit}},
            headers=await sign_in("Root", "admin"),
        )
        assert saved.json()["requirementScoring"]["confidenceLimit"] == limit, saved.text
    ai.answers[GROQ] = [review(confidence=80)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    evaluation = body["requirementEvaluation"]
    assert evaluation["hitlRequired"] is needs_person
    assert body["requirementScore"] == (3 if needs_person else 4)


async def test_checks_that_cannot_be_read_are_reported(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    execute: Execute,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    execute(
        "UPDATE scoring_templates SET rules = '[{\"id\": \"x\"}]' WHERE is_standard"
    )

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


@pytest.mark.parametrize(
    ("text", "words", "found"),
    [
        ("Only an admin may do this", "min", False),
        ("Takes 1 min", "min", True),
        ("Takes 5 mins", "min", True),
        ("The philosophy page", "PHI", False),
        ("Runs at 60fps", "fps", True),
        ("Post it to Slack", "sla", False),
        ("General knowledge", "edge", False),
        ("Covers edge cases", "edge", True),
        ("Data is encrypted", "encrypt", True),
        ("Handles idempotency", "idempoten", True),
        ("Non-compliance is logged", "compliance", True),
        ("As an admin, I want this", "As a", True),
        ("It has a button", "As a", False),
        ("Cuts the time by 20%", "%", True),
        ("Über uns", "ber", False),
    ],
)
def test_a_check_finds_words_and_not_parts_of_words(text: str, words: str, found: bool) -> None:
    condition = {"field": "description", "operator": "contains", "value": words}
    rules = RULES.validate_python([{"id": "r", "name": "R", "condition": condition}])

    result = evaluate_rules(rules, "Title", text, [], [])

    assert result.total_score == (9 if found else 0)


class TracedLangfuse:
    def __init__(self) -> None:
        self.traces: list[str] = []
        self.scores: list[tuple[str, str, float]] = []

    def trace(self, **fields: Any) -> None:
        self.traces.append(fields["id"])

    def generation(self, **_fields: Any) -> None:
        pass

    def score(self, *, trace_id: str, name: str, value: float, **_fields: Any) -> None:
        self.scores.append((trace_id, name, value))


@pytest.fixture
def langfuse(monkeypatch: pytest.MonkeyPatch) -> TracedLangfuse:
    fake = TracedLangfuse()
    monkeypatch.setattr(tracing, "get_langfuse_client", lambda: fake)
    monkeypatch.setattr(langfuse_client, "get_langfuse_client", lambda: fake)
    return fake


async def test_a_saved_score_is_sent_to_the_trace_and_a_simulated_one_is_not(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    langfuse: TracedLangfuse,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    ai.answers[GROQ] = [review(), review()]

    await migrated_client.post(
        f"{URL}/{ticket}/simulate", headers=lead, json={"descriptionOverride": "New text"}
    )
    assert langfuse.scores == []
    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert langfuse.scores == [
        (langfuse.traces[-1], "requirement_score_pct", body["requirementScorePct"])
    ]


@pytest.mark.parametrize(
    ("address", "project", "link"),
    [
        (
            "https://langfuse.example.com/",
            "proj-1",
            "https://langfuse.example.com/project/proj-1/traces/",
        ),
        ("", "proj-1", None),
        ("https://langfuse.example.com", "", None),
    ],
)
async def test_the_link_to_the_trace_comes_from_the_settings(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    langfuse: TracedLangfuse,
    monkeypatch: pytest.MonkeyPatch,
    address: str,
    project: str,
    link: str | None,
) -> None:
    monkeypatch.setattr(settings, "langfuse_public_url", address)
    monkeypatch.setattr(settings, "langfuse_project_id", project)
    ticket = add_ticket(empty_database, STORY)
    ai.answers[GROQ] = [review(), review()]

    simulated = await migrated_client.post(
        f"{URL}/{ticket}/simulate", headers=lead, json={"descriptionOverride": "New text"}
    )
    simulated_trace = langfuse.traces[-1]
    scored = await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)
    trace = langfuse.traces[-1]
    stored = await migrated_client.get(f"/api/v1/jira/tickets/{ticket}", headers=lead)

    for response, trace_id in ((simulated, simulated_trace), (scored, trace), (stored, trace)):
        assert response.status_code == 200, response.text
        evaluation = response.json()["requirementEvaluation"]
        assert evaluation.get("langfuseTraceUrl") == (link + trace_id if link else None)


async def test_every_score_is_kept_with_what_it_was_based_on(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str], ai: Provider
) -> None:
    ticket = add_ticket(empty_database, STORY, "First text", criteria=["It works"])
    ai.answers[GROQ] = [review(adjustment=0), review(adjustment=0)]
    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)
    with connect(empty_database) as database:
        database.execute("UPDATE jira_tickets SET description = 'Second text'")
    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    response = await migrated_client.get(f"{URL}/{ticket}/history", headers=lead)

    assert response.status_code == 200, response.text
    latest, first = response.json()
    assert latest["scoredWith"]["ticket"]["description"] == "Second text"
    assert first["scoredWith"]["ticket"]["description"] == "First text"
    assert first["scoredWith"]["ticket"]["title"] == STORY
    assert first["scoredWith"]["ticket"]["acceptanceCriteria"] == ["It works"]
    assert "Says who it is for" in [check["name"] for check in first["scoredWith"]["checks"]]
    assert first["scoredWith"]["aboutProjects"] == ""
    assert first["requirementEvaluation"]["provenance"]["rules"].startswith("Company standard ")
    assert first["requirementScoredAt"] < latest["requirementScoredAt"]


async def test_the_history_keeps_the_text_about_the_projects_of_the_rule_set(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    follow: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    await follow("Gaming")
    ai.answers[GROQ] = [review(adjustment=0)]
    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)

    [score] = (await migrated_client.get(f"{URL}/{ticket}/history", headers=lead)).json()

    assert score["scoredWith"]["aboutProjects"].startswith("These projects build video games")


async def test_the_history_of_another_project_cannot_be_read(
    migrated_client: AsyncClient, empty_database: str, sign_in: SignIn
) -> None:
    ticket = add_ticket(empty_database)
    tester = await sign_in("Bob", "qa_tester")

    response = await migrated_client.get(f"{URL}/{ticket}/history", headers=tester)

    assert response.status_code == 404


async def test_a_score_is_out_of_date_when_the_rules_or_the_ticket_change(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    follow: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY, "First text")
    ai.answers[GROQ] = [review(adjustment=0), review(adjustment=0)]

    async def outdated() -> list[str]:
        response = await migrated_client.get(f"{URL}/{ticket}", headers=lead)
        assert response.status_code == 200, response.text
        reasons: list[str] = response.json()["outdatedBecause"]
        return reasons

    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)
    assert await outdated() == []

    await follow("Gaming")
    assert await outdated() == ["rules"]

    with connect(empty_database) as database:
        database.execute("UPDATE jira_tickets SET description = 'Second text'")
    assert await outdated() == ["rules", "ticket"]

    await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)
    assert await outdated() == []


async def test_a_score_from_before_the_history_is_not_called_out_of_date(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    breakdown = {
        part: {"score": 1, "max": 1, "notes": ""}
        for part in ("title", "businessValue", "acceptanceCriteria", "clarityConstraints")
    }
    evaluation = {"totalScore": 9, "totalPct": 100, "breakdown": breakdown, "improvements": []}
    ticket = add_ticket(empty_database, STORY, evaluation=evaluation)

    response = await migrated_client.get(f"{URL}/{ticket}", headers=lead)

    assert response.json()["outdatedBecause"] == []


@pytest.mark.parametrize(
    ("tests", "join", "needs"),
    [
        ([("acceptanceCriteria", "contains", "audit")], None, '"audit" in the acceptance criteria'),
        (
            [("title", "contains", "As a"), ("description", "contains", "As a")],
            "OR",
            '"As a" in the title or the description',
        ),
        (
            [("constraints", "contains", "fps"), ("constraints", "contains", "latency")],
            "OR",
            'one of "fps", "latency" in the constraints',
        ),
        (
            [("constraints", "contains", "fps"), ("constraints", "contains", "latency")],
            "AND",
            '"fps" and "latency" in the constraints',
        ),
        ([("acceptanceCriteria", "greaterThan", "2")], None, "at least 3 acceptance criteria"),
        ([("acceptanceCriteria", "greaterThan", "0")], None, "at least 1 acceptance criterion"),
        ([("constraints", "isNotEmpty", "")], None, "constraints filled in"),
        ([("title", "startsWith", "Log")], None, 'title starts with "Log"'),
    ],
)
def test_a_missed_check_says_what_it_needs(
    tests: list[tuple[str, str, str]], join: str | None, needs: str
) -> None:
    conditions = [{"field": f, "operator": o, "value": v} for f, o, v in tests]
    rules = RULES.validate_python(
        [{"id": "r", "name": "R", "conditions": conditions, "logicJoin": join}]
    )

    result = evaluate_rules(rules, "Title", "", [], [])

    assert result.checks
    assert result.checks[0].needs == needs


async def test_a_score_names_the_rule_set_that_was_used(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    follow: Any,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    ai.answers[GROQ] = [review(adjustment=0), review(adjustment=0)]

    first = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()
    await follow("Gaming")
    second = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert first["requirementEvaluation"]["ruleSet"] == "Company standard"
    assert second["requirementEvaluation"]["ruleSet"] == "Gaming"
    met = [check for check in second["requirementEvaluation"]["checks"] if check["met"]]
    assert met
    assert all("needs" not in check for check in met)


@pytest.mark.parametrize(
    ("adjustment", "recorded", "score"),
    # The checks give 3. The AI takes off up to 2 or adds 1, each point as it is.
    [(0, 0, 3), (-1, -1, 2), (-2, -2, 1), (-3, -2, 1), (1, 1, 4), (2, 1, 4)],
)
async def test_the_adjustment_of_the_ai_counts_point_for_point(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    ai: Provider,
    adjustment: int,
    recorded: int,
    score: int,
) -> None:
    ticket = add_ticket(empty_database, STORY)
    ai.answers[GROQ] = [review(adjustment=adjustment, confidence=95)]

    body = (await migrated_client.post(f"{URL}/{ticket}/score", headers=lead)).json()

    assert body["requirementEvaluation"]["rulesScore"] == 3
    assert body["requirementEvaluation"]["llmAdjustment"] == recorded
    assert body["requirementScore"] == score
