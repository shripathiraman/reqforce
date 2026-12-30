"""The contract is `frontend/src/types/export.types.ts` and the legacy export.service.ts."""

from __future__ import annotations

import csv
from io import BytesIO, StringIO
from uuid import uuid4

import pytest
from httpx import AsyncClient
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


async def test_an_excel_export_has_the_steps(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    job = await migrated_client.post(URL, json={"format": "excel"}, headers=ada)
    file = await migrated_client.get(f"{URL}/{job.json()['id']}/download", headers=ada)

    rows = list(load_workbook(BytesIO(file.content)).active.iter_rows(values_only=True))
    assert [row[-1] for row in rows] == ["Steps", *["1. Click -> Done"] * 3]


async def test_an_export_that_cannot_be_made_is_refused(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    pdf = await migrated_client.post(URL, json={"format": "pdf"}, headers=ada)
    zephyr = await migrated_client.post(URL, json={"format": "zephyr"}, headers=ada)
    empty = await migrated_client.post(
        URL, json={"format": "csv", "filters": {"module": "None"}}, headers=ada
    )

    assert [r.status_code for r in (pdf, zephyr, empty)] == [400, 400, 400]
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
