"""The contract is `frontend/src/types/test-case.types.ts` and the legacy test-cases.service.ts."""

from __future__ import annotations

from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn, connect

URL = "/api/v1/test-cases"


@pytest.fixture
async def lead(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "qa_lead")


def add_test_case(
    database: str,
    title: str = "Log in",
    *,
    key: str = "REQ-1",
    status: str = "pending_review",
    project_id: UUID | None = None,
) -> str:
    """A test case with one step."""
    test_case_id, ticket_id = uuid4(), uuid4()
    with connect(database) as connection:
        connection.execute(
            "INSERT INTO jira_tickets (id, jira_key, jira_id, project_id, summary)"
            " VALUES (%s, %s, %s, %s, 'Login')",
            (ticket_id, key, key, project_id or uuid4()),
        )
        connection.execute(
            "INSERT INTO test_cases"
            " (id, ticket_id, title, type, status, traceability_link, generation_cost)"
            " VALUES (%s, %s, %s, 'positive', %s, %s, 0.0125)",
            (test_case_id, ticket_id, title, status, key),
        )
        connection.execute(
            "INSERT INTO test_steps (test_case_id, step_number, action, expected_result)"
            " VALUES (%s, 1, 'Open the page', 'It opens')",
            (test_case_id,),
        )
    return str(test_case_id)


async def test_saving_the_editor_replaces_the_steps(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    test_case = add_test_case(empty_database)
    steps = [
        {"stepNumber": 1, "action": "Open /login", "expectedResult": "The form is shown"},
        {
            "stepNumber": 2,
            "action": "Submit",
            "expectedResult": "The dashboard opens",
            "inputData": "ada@example.com",
            "precondition": "Ada has an account",
        },
    ]

    saved = await migrated_client.patch(
        f"{URL}/{test_case}",
        json={"title": "Sign in", "priority": "high", "tags": ["smoke"], "steps": steps},
        headers=lead,
    )

    assert saved.status_code == 200, saved.text
    assert (saved.json()["title"], saved.json()["priority"]) == ("Sign in", "high")
    reloaded = (await migrated_client.get(f"{URL}/{test_case}", headers=lead)).json()
    assert reloaded == saved.json()
    assert [(s["stepNumber"], s["action"], s["inputData"]) for s in reloaded["steps"]] == [
        (1, "Open /login", None),
        (2, "Submit", "ada@example.com"),
    ]


async def test_an_edit_without_steps_keeps_them(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    test_case = add_test_case(empty_database)

    saved = await migrated_client.patch(
        f"{URL}/{test_case}", json={"title": "Sign in"}, headers=lead
    )

    assert [s["action"] for s in saved.json()["steps"]] == ["Open the page"]


async def test_deleting_the_last_step_is_saved(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    test_case = add_test_case(empty_database)

    await migrated_client.patch(f"{URL}/{test_case}", json={"steps": []}, headers=lead)

    detail = await migrated_client.get(f"{URL}/{test_case}", headers=lead)
    assert detail.json()["steps"] == []


async def test_the_drawer_gets_the_ticket_key_and_the_cost(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    test_case = add_test_case(empty_database, key="REQ-7")

    detail = (await migrated_client.get(f"{URL}/{test_case}", headers=lead)).json()

    assert (detail["ticketKey"], detail["estimatedCostEur"]) == ("REQ-7", 0.0125)


async def test_the_list_filters_by_story_and_project(
    migrated_client: AsyncClient, empty_database: str, lead: dict[str, str]
) -> None:
    project_id = uuid4()
    with connect(empty_database) as database:
        database.execute(
            "INSERT INTO jira_projects (id, project_key, project_name, created_by)"
            " VALUES (%s, 'DM', 'Demo', %s)",
            (project_id, uuid4()),
        )
    add_test_case(empty_database, "In DM", key="DM-1", project_id=project_id)
    add_test_case(empty_database, "Elsewhere", key="REQ-1")

    async def titles(**filters: str) -> list[str]:
        response = await migrated_client.get(URL, params=filters, headers=lead)
        assert response.json()["pagination"]["total"] == len(response.json()["data"])
        return [t["title"] for t in response.json()["data"]]

    assert await titles(storyKey="REQ-1") == ["Elsewhere"]
    assert await titles(projectKey="DM") == ["In DM"]
    assert len(await titles()) == 2


@pytest.mark.parametrize(("action", "body"), [("approve", None), ("reject", {"reason": "Vague"})])
async def test_only_a_pending_test_case_can_be_decided(
    migrated_client: AsyncClient,
    empty_database: str,
    lead: dict[str, str],
    action: str,
    body: dict[str, str] | None,
) -> None:
    test_case = add_test_case(empty_database)

    first = await migrated_client.post(f"{URL}/{test_case}/{action}", json=body, headers=lead)
    second = await migrated_client.post(f"{URL}/{test_case}/{action}", json=body, headers=lead)

    assert first.status_code == 200, first.text
    assert (second.status_code, second.json()["message"]) == (
        400,
        f"Cannot {action} test case with status: {first.json()['status']}",
    )
