"""The spec is docs/specs/test-evaluation.md."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn
from tests.fake_llm import Execute

URL = "/api/v1/evaluation"
Headers = dict[str, str]
FULL = {"correctness", "faithfulness", "completeness", "relevancy", "structural_quality"}


@pytest.fixture
async def tester(sign_in: SignIn) -> Headers:
    return await sign_in("Tess", "qa_tester")


@pytest.fixture
def test_case(migrated_client: AsyncClient, execute: Execute) -> Callable[..., str]:
    def run(description: str = "") -> str:
        ticket, case, project = uuid4(), uuid4(), uuid4()
        execute(
            "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
            " VALUES (%s, %s, 'P', uuid_generate_v4())",
            project,
            f"P{project.hex[:5]}",
        )
        execute(
            "INSERT INTO jira_tickets (id, project_id, jira_id, jira_key, summary, description,"
            " acceptance_criteria, parsed_fields)"
            " VALUES (%s, %s, %s, %s, 'Password reset', %s,"
            """ '["Email arrives quickly"]',"""
            # Edited since, so the parser's own copy is out of date
            """ '{"acceptanceCriteria": ["A criterion that was removed"]}')""",
            ticket,
            project,
            ticket.hex[:8],
            ticket.hex[:8],
            description,
        )
        execute(
            "INSERT INTO test_cases (id, ticket_id, title, type)"
            " VALUES (%s, %s, 'Password reset', 'positive')",
            case,
            ticket,
        )
        for number, action in enumerate(["Open the password page", "Click reset"], 1):
            execute(
                "INSERT INTO test_steps (test_case_id, step_number, action, expected_result)"
                " VALUES (%s, %s, %s, 'Email arrives quickly')",
                case,
                number,
                action,
            )
        return str(case)

    return run


async def evaluate(client: AsyncClient, who: Headers, *cases: str, **more: Any) -> Any:
    return await client.post(
        f"{URL}/trigger", json={"testCaseIds": list(cases), **more}, headers=who
    )


async def test_an_evaluation_is_finished_when_the_answer_comes(
    migrated_client: AsyncClient, tester: Headers, test_case: Callable[..., str]
) -> None:
    case = test_case()

    started = await evaluate(migrated_client, tester, case, case, metricSet="full")

    assert started.status_code == 200, started.text
    run = started.json()
    assert (run["status"], run["testCaseCount"], run["metricSet"]) == ("completed", 1, "full")
    latest = await migrated_client.get(f"{URL}/results/{case}/latest", headers=tester)
    result = latest.json()
    assert (result["runId"], result["testCaseId"]) == (run["runId"], case)
    assert result["evaluatedAt"].endswith("Z")
    assert set(result["metrics"]) == FULL
    # All words of the only criterion are in the steps
    assert result["metrics"]["completeness"]["score"] == 1
    assert "100%" in result["metrics"]["completeness"]["reason"]
    # A When and a Then, but nothing says what is given
    assert result["metrics"]["structural_quality"] == {
        "score": 0.7,
        "passed": True,
        "reason": "Structural quality scored 70%. No Given.",
    }
    # No model was asked
    assert result["costEuro"] == 0
    detail = (await migrated_client.get(f"{URL}/runs/{run['runId']}", headers=tester)).json()
    assert (detail["runId"], detail["passedCount"] + detail["failedCount"]) == (run["runId"], 1)
    assert detail["averageScore"] == result["overallScore"]
    assert [row["testCaseId"] for row in detail["results"]] == [case]


@pytest.mark.parametrize(
    ("given", "then", "score", "reason"),
    [
        ("A user has an account", "An email arrives", 1, "It has a Given, a When and a Then."),
        ("A user has an account", "", 0.4, "A When or a Then is missing."),
    ],
)
async def test_one_scenario_is_a_whole_test_case(
    migrated_client: AsyncClient,
    tester: Headers,
    test_case: Callable[..., str],
    execute: Execute,
    given: str,
    then: str,
    score: float,
    reason: str,
) -> None:
    case = test_case()
    execute("DELETE FROM test_steps WHERE test_case_id = %s", case)
    execute(
        "INSERT INTO test_steps (test_case_id, step_number, action, precondition,"
        " expected_result) VALUES (%s, 1, 'The user asks for a password reset', %s, %s)",
        case,
        given,
        then,
    )

    await evaluate(migrated_client, tester, case, metricSet="full")

    latest = await migrated_client.get(f"{URL}/results/{case}/latest", headers=tester)
    structure = latest.json()["metrics"]["structural_quality"]
    assert (structure["score"], structure["passed"]) == (score, score >= 0.5)
    assert structure["reason"].endswith(reason)


async def test_the_quick_set_has_two_measures(
    migrated_client: AsyncClient, tester: Headers, test_case: Callable[..., str]
) -> None:
    case = test_case()

    await evaluate(migrated_client, tester, case, metricSet="lite")

    latest = await migrated_client.get(f"{URL}/results/{case}/latest", headers=tester)
    assert set(latest.json()["metrics"]) == {"correctness", "faithfulness"}


async def test_the_description_counts_as_part_of_the_requirement(
    migrated_client: AsyncClient, tester: Headers, test_case: Callable[..., str]
) -> None:
    short, long = test_case(), test_case("The email arrives quickly after a click on reset")

    await evaluate(migrated_client, tester, short, long, metricSet="full")

    scores = [
        (await migrated_client.get(f"{URL}/results/{case}/latest", headers=tester)).json()
        for case in (short, long)
    ]
    relevancy = [score["metrics"]["relevancy"]["score"] for score in scores]
    assert relevancy[0] < relevancy[1]


async def test_a_score_does_not_decide_about_a_test_case(
    migrated_client: AsyncClient, tester: Headers, test_case: Callable[..., str], execute: Execute
) -> None:
    await evaluate(migrated_client, tester, test_case(), metricSet="full")

    assert execute("SELECT DISTINCT status::text FROM test_cases") == [("pending_review",)]


async def test_an_unknown_test_case_evaluates_nothing(
    migrated_client: AsyncClient, tester: Headers, test_case: Callable[..., str], execute: Execute
) -> None:
    missing: UUID = uuid4()

    refused = await evaluate(migrated_client, tester, test_case(), str(missing))

    assert refused.status_code == 400
    assert execute("SELECT count(*) FROM evaluation_runs") == [(0,)]


async def test_a_viewer_cannot_start_an_evaluation(
    migrated_client: AsyncClient, sign_in: SignIn, test_case: Callable[..., str]
) -> None:
    case = test_case()

    assert (await evaluate(migrated_client, await sign_in("Vic", "viewer"), case)).status_code == 403
    assert (await evaluate(migrated_client, {}, case)).status_code == 401


async def test_nothing_answers_without_a_login(migrated_client: AsyncClient) -> None:
    for path in ("evaluate", "evaluate/batch", "engine/health"):
        assert (await migrated_client.post(f"{URL}/{path}", json={})).status_code in (401, 404)
        assert (await migrated_client.get(f"{URL}/{path}")).status_code in (401, 404)
