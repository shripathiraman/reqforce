"""The contract is `frontend/src/types/export.types.ts` and the legacy export.service.ts."""

from __future__ import annotations

import csv
from io import BytesIO, StringIO
from typing import Any
from uuid import uuid4

import pytest
from httpx import AsyncClient, Response
from openpyxl import load_workbook
from tests.conftest import SignIn, connect

URL = "/api/v1/export"


@pytest.fixture
async def ada(empty_database: str, sign_in: SignIn) -> dict[str, str]:
    """Ada, with three test cases in the database."""
    headers = await sign_in("Ada", "qa_tester")
    with connect(empty_database) as database:
        for title, module, priority, key, day in (
            ("Log in", "Login", "high", "REQ-1", "2026-01-10"),
            ("Log out", "Login", "low", "REQ-2", "2026-01-20"),
            ("Pay", "Payments", "low", "REQ-3", "2026-01-20"),
        ):
            test_case = uuid4()
            database.execute(
                "INSERT INTO test_cases"
                " (id, ticket_id, title, module, type, priority, traceability_link, created_at)"
                " VALUES (%s, %s, %s, %s, 'positive', %s, %s, %s)",
                (test_case, uuid4(), title, module, priority, key, f"{day} 15:00"),
            )
            database.execute(
                "INSERT INTO test_steps (test_case_id, step_number, action, expected_result)"
                " VALUES (%s, 1, 'Click', 'Done')",
                (test_case,),
            )
    return headers


async def test_the_preview_counts_what_the_filters_select(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    async def records(**filters: str) -> int:
        response = await migrated_client.get(
            f"{URL}/preview", params={"format": "csv", **filters}, headers=ada
        )
        assert response.status_code == 200, response.text
        count: int = response.json()["records"]
        return count

    assert await records() == 3
    assert await records(module="Login") == 2
    assert await records(priority="low", module="Login") == 1
    assert await records(ticketKey="REQ-1, REQ-3") == 2
    assert await records(startDate="2026-01-11", endDate="2026-01-20") == 2
    preview = await migrated_client.get(f"{URL}/preview", params={"format": "excel"}, headers=ada)
    assert preview.json() == {"records": 3, "estimatedSize": "2 KB", "estimatedTime": "1 sec"}


async def test_an_export_holds_what_the_filters_select(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    job = await migrated_client.post(
        URL, json={"format": "csv", "filters": {"module": "Login"}}, headers=ada
    )
    file = await migrated_client.get(f"{URL}/{job.json()['id']}/download", headers=ada)

    assert job.status_code == 201, job.text
    assert (job.json()["status"], job.json()["testCaseCount"]) == ("completed", 2)
    assert [row["Title"] for row in csv.DictReader(StringIO(file.text))] == ["Log in", "Log out"]


COLUMNS = [
    "Test Case ID",
    "Title",
    "Module",
    "Type",
    "Priority",
    "Status",
    "Story",
    "Step #",
    "Action",
    "Input Data",
    "Expected Result",
    "Precondition",
    "Tags",
]


@pytest.fixture
def refund(ada: dict[str, str], empty_database: str) -> str:
    """The ID of a test case with everything in it, and two steps."""
    test_case = uuid4()
    with connect(empty_database) as database:
        database.execute(
            "INSERT INTO test_cases (id, test_case_id, ticket_id, title, module, type, priority,"
            " status, traceability_link, tags) VALUES (%s, 900, %s, 'Refund', 'Payments',"
            " 'negative', 'medium', 'approved', 'REQ-9', '[\"money\", \"refund\"]')",
            (test_case, uuid4()),
        )
        for number, action, data in ((2, '=HYPERLINK("x")', "-5"), (1, "Open, then wait", "")):
            database.execute(
                "INSERT INTO test_steps (test_case_id, step_number, action, input_data,"
                " expected_result, precondition) VALUES (%s, %s, %s, %s, 'Shown', 'Paid')",
                (test_case, number, action, data),
            )
    return str(test_case)


async def download(client: AsyncClient, headers: dict[str, str], **request: Any) -> Response:
    job = await client.post(URL, json=request, headers=headers)
    assert job.status_code == 201, job.text
    return await client.get(f"{URL}/{job.json()['id']}/download", headers=headers)


async def test_a_csv_has_one_row_for_each_step(
    migrated_client: AsyncClient, ada: dict[str, str], refund: str
) -> None:
    file = await download(migrated_client, ada, format="csv", testCaseIds=[refund])

    header, first, second = csv.reader(StringIO(file.text))
    about = ["900", "Refund", "Payments", "negative", "medium", "approved", "REQ-9"]
    assert header == COLUMNS
    assert first == [*about, "1", "Open, then wait", "", "Shown", "Paid", "money; refund"]
    # A spreadsheet would run a text that starts with "=". A number is harmless.
    assert second[7:10] == ["2", '\'=HYPERLINK("x")', "-5"]


async def test_an_excel_file_has_the_same_rows_and_a_summary(
    migrated_client: AsyncClient, ada: dict[str, str], refund: str
) -> None:
    file = await download(migrated_client, ada, format="excel")

    workbook = load_workbook(BytesIO(file.content))
    rows = list(workbook["Test Cases"].iter_rows(values_only=True))
    assert list(rows[0]) == COLUMNS
    assert len(rows) == 1 + 3 + 2
    formula = next(row for row in workbook["Test Cases"].iter_rows() if row[7].value == 2)[8]
    assert (formula.value, formula.data_type) == ('=HYPERLINK("x")', "s")
    summary = dict(workbook["Summary"].iter_rows(values_only=True, max_col=2))
    assert (summary["Total Test Cases"], summary["Type: positive"]) == (4, 3)
    assert summary["Priority: low"] == 2


async def test_a_zephyr_file_can_be_imported(
    migrated_client: AsyncClient, ada: dict[str, str], refund: str
) -> None:
    file = await download(migrated_client, ada, format="zephyr", testCaseIds=[refund])

    content = file.json()
    assert (content["version"], content["source"]) == (1, "Qyntra")
    assert content["testCases"] == [
        {
            "name": "Refund",
            "objective": "Refund",
            "precondition": "Paid",
            "folder": "/Payments",
            "status": "Approved",
            "priority": "Normal",
            "labels": ["money", "refund"],
            "customFields": {"testCaseId": 900, "traceabilityLink": "REQ-9", "type": "negative"},
            "testScript": {
                "type": "STEP_BY_STEP",
                "steps": [
                    {"description": "Open, then wait", "testData": "", "expectedResult": "Shown"},
                    {
                        "description": '=HYPERLINK("x")',
                        "testData": "-5",
                        "expectedResult": "Shown",
                    },
                ],
            },
        }
    ]


async def test_a_person_can_leave_fields_out(
    migrated_client: AsyncClient, ada: dict[str, str], refund: str
) -> None:
    config = {"includeSteps": False, "includeMetadata": False, "includeTags": False}

    file = await download(migrated_client, ada, format="csv", testCaseIds=[refund], config=config)

    assert list(csv.reader(StringIO(file.text))) == [
        ["Test Case ID", "Title", "Story"],
        ["900", "Refund", "REQ-9"],
    ]


async def test_the_file_has_the_name_of_the_export(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    job = await migrated_client.post(
        URL, json={"format": "csv", "exportName": "Sprint 14: ../Zahlung (Übersicht)"}, headers=ada
    )

    assert job.json()["fileName"] == "sprint-14-zahlung-übersicht.csv"


async def test_an_export_that_cannot_be_made_is_refused(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    pdf = await migrated_client.post(URL, json={"format": "pdf"}, headers=ada)
    empty = await migrated_client.post(
        URL, json={"format": "csv", "filters": {"module": "None"}}, headers=ada
    )

    assert [r.status_code for r in (pdf, empty)] == [400, 400]
    assert empty.json()["message"] == "No test cases found matching the specified criteria"
    history = await migrated_client.get(URL, headers=ada)
    assert history.json()["data"] == []


async def test_the_history_has_pages_and_only_the_users_own_exports(
    migrated_client: AsyncClient, ada: dict[str, str], sign_in: SignIn
) -> None:
    ids = []
    for _ in range(3):
        job = await migrated_client.post(URL, json={"format": "csv"}, headers=ada)
        ids.append(job.json()["id"])
    bob = await sign_in("Bob", "admin")

    first = await migrated_client.get(URL, params={"page": 1, "pageSize": 2}, headers=ada)
    second = await migrated_client.get(URL, params={"page": 2, "pageSize": 2}, headers=ada)
    others = await migrated_client.get(URL, headers=bob)
    refused = [
        await migrated_client.get(f"{URL}/{ids[0]}", headers=bob),
        await migrated_client.get(f"{URL}/{ids[0]}/download", headers=bob),
        await migrated_client.delete(f"{URL}/{ids[0]}", headers=bob),
    ]

    assert first.json()["pagination"] == {"page": 1, "pageSize": 2, "total": 3, "totalPages": 2}
    assert [j["id"] for j in first.json()["data"] + second.json()["data"]] == ids[::-1]
    assert others.json()["data"] == []
    assert [r.status_code for r in refused] == [404, 404, 404]


async def test_a_deleted_export_is_gone(migrated_client: AsyncClient, ada: dict[str, str]) -> None:
    job = (await migrated_client.post(URL, json={"format": "csv"}, headers=ada)).json()

    deleted = await migrated_client.delete(f"{URL}/{job['id']}", headers=ada)

    assert deleted.status_code == 204
    assert (await migrated_client.get(f"{URL}/{job['id']}", headers=ada)).status_code == 404


async def test_a_feature_file_has_one_scenario_for_each_test_case(
    migrated_client: AsyncClient, ada: dict[str, str], empty_database: str
) -> None:
    test_case = uuid4()
    with connect(empty_database) as database:
        database.execute(
            "INSERT INTO test_cases (id, test_case_id, ticket_id, title, module, type, priority,"
            " status, traceability_link, tags) VALUES (%s, 900, %s, E'Refund is\\npaid',"
            " 'Payments', 'edge_case', 'medium', 'approved', 'REQ-9', '[\"money back\"]')",
            (test_case, uuid4()),
        )
        database.execute(
            "INSERT INTO test_steps (test_case_id, step_number, action, input_data,"
            " precondition, expected_result) VALUES (%s, 1, %s, 'EUR 12', %s, %s)",
            (
                test_case,
                "When the clerk sends the refund",
                "an order is paid\nAssumption: refunds are allowed for 30 days",
                "the customer is refunded\nthe order says 'Refunded'",
            ),
        )

    file = await download(migrated_client, ada, format="gherkin", testCaseIds=[str(test_case)])

    assert file.headers["content-type"].startswith("text/plain")
    assert ".feature" in file.headers["content-disposition"]
    assert file.text == (
        "Feature: Test cases for REQ-9\n"
        "\n"
        "  @TC-900 @REQ-9 @edge_case @medium @money-back\n"
        "  Scenario: Refund is paid\n"
        "    Given an order is paid\n"
        "    # Assumption: refunds are allowed for 30 days\n"
        "    When the clerk sends the refund\n"
        "    And the input is: EUR 12\n"
        "    Then the customer is refunded\n"
        "    And the order says 'Refunded'\n"
    )
