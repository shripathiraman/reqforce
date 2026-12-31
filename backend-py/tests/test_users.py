"""User Management: who may manage whom, what a search finds, and which projects a person sees."""

from __future__ import annotations

import csv
import io
from collections.abc import Awaitable, Callable
from typing import Any

import pytest
from httpx import AsyncClient, Response
from tests.conftest import Alembic, SignIn
from tests.fake_jira import API, Headers
from tests.fake_llm import Execute

USERS = "/api/v1/users"
AUTH = "/api/v1/auth"

Add = Callable[..., Awaitable[dict[str, Any]]]


@pytest.fixture
async def admin(sign_in: SignIn) -> Headers:
    return await sign_in("Ada", "admin")


@pytest.fixture
async def lead(sign_in: SignIn) -> Headers:
    return await sign_in("Lea", "qa_lead")


@pytest.fixture
def add(migrated_client: AsyncClient, admin: Headers) -> Add:
    async def run(name: str, role: str = "qa_tester", **fields: Any) -> dict[str, Any]:
        response = await migrated_client.post(
            USERS,
            headers=admin,
            json={"name": name, "email": f"{name.lower()}@example.com", "role": role, **fields},
        )
        assert response.status_code == 201, response.text
        return response.json()

    return run


@pytest.fixture
async def projects(migrated_client: AsyncClient, admin: Headers) -> None:
    for key in ("DM", "PAY"):
        response = await migrated_client.post(
            f"{API}/projects", headers=admin, json={"projectKey": key, "projectName": key}
        )
        assert response.status_code == 201, response.text


async def first_sign_in(client: AsyncClient, email: str, temporary: str) -> Response:
    waiting = await client.post(f"{AUTH}/login", json={"email": email, "password": temporary})
    assert waiting.json()["mustChangePassword"], waiting.text
    return await client.post(
        f"{AUTH}/change-password",
        json={
            "changePasswordToken": waiting.json()["changePasswordToken"],
            "currentPassword": temporary,
            "newPassword": "Correct-horse-9",
        },
    )


async def find(client: AsyncClient, headers: Headers, **params: Any) -> list[str]:
    response = await client.get(USERS, headers=headers, params=params)
    assert response.status_code == 200, response.text
    return sorted(person["name"] for person in response.json()["data"])


# ─── The list ────────────────────────────────────────────────


async def test_search_looks_at_everyone_and_not_at_one_page(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    for name in ("Tess", "Theo", "Vic"):
        await add(name)

    page = await migrated_client.get(
        USERS, headers=admin, params={"search": "TESS", "pageSize": 1}
    )

    assert [person["name"] for person in page.json()["data"]] == ["Tess"]
    assert page.json()["total"] == 1
    assert await find(migrated_client, admin, search="t") == ["Tess", "Theo"]
    assert await find(migrated_client, admin, search="vic@example") == ["Vic"]


async def test_a_search_takes_percent_and_underscore_literally(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    await add("Tess")

    assert await find(migrated_client, admin, search="%") == []
    assert await find(migrated_client, admin, search="t_ss") == []


async def test_the_list_filters_by_role_project_and_access(
    migrated_client: AsyncClient, admin: Headers, add: Add, projects: None
) -> None:
    await add("Tess", projects=["DM"])
    vic = await add("Vic", "viewer", projects=["DM", "PAY"])
    await migrated_client.patch(
        f"{USERS}/{vic['id']}", headers=admin, json={"status": "inactive"}
    )

    assert await find(migrated_client, admin, role="viewer") == ["Vic"]
    assert await find(migrated_client, admin, project="PAY") == ["Vic"]
    assert await find(migrated_client, admin, project="DM") == ["Tess", "Vic"]
    assert await find(migrated_client, admin, active=False) == ["Vic"]
    assert await find(migrated_client, admin, active=True) == ["Ada", "Tess"]


async def test_people_are_listed_by_name(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    for name in ("vic", "Tess", "Bo"):
        await add(name)

    response = await migrated_client.get(USERS, headers=admin)

    assert [person["name"] for person in response.json()["data"]] == ["Ada", "Bo", "Tess", "vic"]


async def test_last_sign_in_is_not_the_last_change_of_the_account(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    tess = await add("Tess")
    path = f"{USERS}/{tess['id']}"

    changed = await migrated_client.patch(path, headers=admin, json={"name": "Tess B"})
    assert changed.json()["lastSignedInAt"] is None

    response = await first_sign_in(migrated_client, tess["email"], tess["tempPassword"])
    assert response.status_code == 200, response.text
    signed_in = (await migrated_client.get(path, headers=admin)).json()["lastSignedInAt"]
    assert signed_in is not None

    token = {"Authorization": f"Bearer {response.json()['accessToken']}"}
    await migrated_client.post(f"{AUTH}/logout", headers=token)
    after = (await migrated_client.get(path, headers=admin)).json()["lastSignedInAt"]
    assert after == signed_in


async def test_the_export_has_the_names_of_the_page(
    migrated_client: AsyncClient, admin: Headers, add: Add, projects: None
) -> None:
    await add("=Tess", projects=["DM", "PAY"], email="tess@example.com")

    response = await migrated_client.get(f"{USERS}/export", headers=admin)

    rows = list(csv.DictReader(io.StringIO(response.text)))
    tess = next(row for row in rows if row["Email"] == "tess@example.com")
    assert tess["Role"] == "BA / QA"
    assert tess["Projects"] == "DM, PAY"
    assert tess["Access"] == "Active"
    assert tess["Last sign-in"] == ""
    # A spreadsheet would run it as a formula
    assert tess["Name"] == "'=Tess"
    assert next(row for row in rows if row["Name"] == "Ada")["Projects"] == "All"


# ─── Project access ──────────────────────────────────────────


async def test_a_person_sees_the_projects_they_are_given(
    migrated_client: AsyncClient, admin: Headers, add: Add, projects: None
) -> None:
    tess = await add("Tess", projects=["DM"])
    assert tess["projects"] == ["DM"]
    session = await first_sign_in(migrated_client, tess["email"], tess["tempPassword"])
    token = {"Authorization": f"Bearer {session.json()['accessToken']}"}

    async def visible() -> list[str]:
        response = await migrated_client.get(f"{API}/projects", headers=token)
        return [project["projectKey"] for project in response.json()]

    assert await visible() == ["DM"]

    changed = await migrated_client.patch(
        f"{USERS}/{tess['id']}", headers=admin, json={"projects": ["PAY"]}
    )
    assert changed.json()["projects"] == ["PAY"]
    assert await visible() == ["PAY"]
    # Connector Settings changes the same list
    people = (await migrated_client.get(f"{API}/people", headers=admin)).json()
    assert [person["projects"] for person in people] == [["PAY"]]

    await migrated_client.patch(f"{USERS}/{tess['id']}", headers=admin, json={"name": "Tess B"})
    assert await visible() == ["PAY"]


async def test_an_unknown_project_is_refused_and_nothing_is_saved(
    migrated_client: AsyncClient, admin: Headers, add: Add, projects: None
) -> None:
    tess = await add("Tess", projects=["DM"])

    changed = await migrated_client.patch(
        f"{USERS}/{tess['id']}", headers=admin, json={"name": "Other", "projects": ["NOPE"]}
    )
    created = await migrated_client.post(
        USERS,
        headers=admin,
        json={"name": "Vic", "email": "vic@example.com", "projects": ["NOPE"]},
    )

    assert (changed.status_code, created.status_code) == (404, 404)
    assert "NOPE" in changed.text
    assert await find(migrated_client, admin) == ["Ada", "Tess"]


# ─── Who may manage whom ─────────────────────────────────────


async def test_a_lead_manages_testers_and_viewers(
    migrated_client: AsyncClient, lead: Headers, projects: None
) -> None:
    created = await migrated_client.post(
        USERS,
        headers=lead,
        json={"name": "Tess", "email": "tess@example.com", "role": "qa_tester", "projects": ["DM"]},
    )
    assert created.status_code == 201, created.text
    path = f"{USERS}/{created.json()['id']}"

    for body in ({"role": "viewer"}, {"status": "inactive"}, {"status": "active"}):
        response = await migrated_client.patch(path, headers=lead, json=body)
        assert response.status_code == 200, response.text
    assert (await migrated_client.post(f"{path}/reset-password", headers=lead)).status_code == 200
    assert (await migrated_client.delete(path, headers=lead)).status_code == 204


@pytest.mark.parametrize("role", ["admin", "qa_lead"])
async def test_a_lead_cannot_touch_admins_and_other_leads(
    migrated_client: AsyncClient, lead: Headers, add: Add, role: str
) -> None:
    grace = await add("Grace", role)
    path = f"{USERS}/{grace['id']}"

    answers = [
        await migrated_client.patch(path, headers=lead, json={"name": "Mine"}),
        await migrated_client.patch(path, headers=lead, json={"role": "viewer"}),
        await migrated_client.post(f"{path}/reset-password", headers=lead),
        await migrated_client.patch(f"{path}/deactivate", headers=lead),
        await migrated_client.delete(path, headers=lead),
    ]

    assert {answer.status_code for answer in answers} == {403}


@pytest.mark.parametrize("role", ["admin", "qa_lead"])
async def test_a_lead_cannot_make_admins_or_leads(
    migrated_client: AsyncClient, lead: Headers, add: Add, role: str
) -> None:
    tess = await add("Tess")

    created = await migrated_client.post(
        USERS, headers=lead, json={"name": "Vic", "email": "vic@example.com", "role": role}
    )
    raised = await migrated_client.patch(
        f"{USERS}/{tess['id']}", headers=lead, json={"role": role}
    )

    assert (created.status_code, raised.status_code) == (403, 403)


@pytest.mark.parametrize("role", ["qa_tester", "viewer"])
async def test_testers_and_viewers_manage_nobody(
    migrated_client: AsyncClient, sign_in: SignIn, add: Add, role: str
) -> None:
    vic = await add("Vic")
    headers = await sign_in("Tess", role)

    answers = [
        await migrated_client.get(USERS, headers=headers),
        await migrated_client.get(f"{USERS}/export", headers=headers),
        await migrated_client.post(
            USERS, headers=headers, json={"name": "Bo", "email": "bo@example.com"}
        ),
        await migrated_client.patch(f"{USERS}/{vic['id']}", headers=headers, json={"name": "X"}),
        await migrated_client.delete(f"{USERS}/{vic['id']}", headers=headers),
    ]

    assert {answer.status_code for answer in answers} == {403}


async def test_nobody_locks_themselves_out(
    migrated_client: AsyncClient, admin: Headers
) -> None:
    me = (await migrated_client.get(f"{AUTH}/me", headers=admin)).json()["id"]
    path = f"{USERS}/{me}"

    refused = [
        await migrated_client.patch(path, headers=admin, json={"role": "viewer"}),
        await migrated_client.patch(path, headers=admin, json={"status": "inactive"}),
        await migrated_client.patch(f"{path}/deactivate", headers=admin),
        await migrated_client.post(f"{path}/reset-password", headers=admin),
        await migrated_client.delete(path, headers=admin),
    ]
    renamed = await migrated_client.patch(
        path, headers=admin, json={"name": "Ada L", "role": "admin", "status": "active"}
    )

    assert {answer.status_code for answer in refused} == {400}
    assert renamed.status_code == 200, renamed.text


# ─── Adding and removing ─────────────────────────────────────


async def test_a_removed_person_is_gone_and_can_be_added_again(
    migrated_client: AsyncClient, admin: Headers, add: Add, projects: None, execute: Execute
) -> None:
    tess = await add("Tess", projects=["DM"])
    execute("UPDATE users SET primary_llm_api_key = 'old' WHERE id = %s", tess["id"])
    path = f"{USERS}/{tess['id']}"
    await migrated_client.delete(path, headers=admin)

    assert (await migrated_client.get(path, headers=admin)).status_code == 404
    revived = await migrated_client.patch(path, headers=admin, json={"status": "active"})
    assert revived.status_code == 404

    again = await add("Tessa", "viewer", email="tess@example.com")

    assert again["id"] == tess["id"]
    assert (again["name"], again["role"], again["status"]) == ("Tessa", "viewer", "active")
    assert again["projects"] == []
    assert again["tempPassword"] != tess["tempPassword"]
    assert execute("SELECT primary_llm_api_key FROM users WHERE id = %s", tess["id"]) == [(None,)]


async def test_an_email_that_is_in_use_or_is_not_an_email_is_refused(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    await add("Tess")

    async def status(email: str) -> int:
        response = await migrated_client.post(
            USERS, headers=admin, json={"name": "Vic", "email": email}
        )
        return response.status_code

    assert await status("TESS@example.com ") == 409
    assert await status("not an email") == 422


async def test_an_account_cannot_be_removed_through_its_status(
    migrated_client: AsyncClient, admin: Headers, add: Add
) -> None:
    tess = await add("Tess")

    response = await migrated_client.patch(
        f"{USERS}/{tess['id']}", headers=admin, json={"status": "deleted"}
    )

    assert response.status_code == 422


async def test_earlier_sign_ins_are_taken_from_the_audit_log(
    empty_database: str, alembic: Alembic, execute: Execute
) -> None:
    assert alembic("upgrade", "0009_company_standard").returncode == 0
    execute(
        "INSERT INTO users (id, email, password_hash, name) VALUES"
        " ('00000000-0000-0000-0000-00000000000a', 'a@example.com', 'x', 'A'),"
        " ('00000000-0000-0000-0000-00000000000b', 'b@example.com', 'x', 'B')"
    )
    for outcome, day in (("success", 1), ("success", 2), ("failed", 3)):
        execute(
            "INSERT INTO audit_logs (user_id, user_name, user_role, action_type, entity_type,"
            " entity_id, after_snapshot, created_at) VALUES"
            " ('00000000-0000-0000-0000-00000000000a', 'A', 'viewer', 'login', 'user', 'a',"
            " jsonb_build_object('outcome', %s::text), make_timestamp(2026, 12, %s, 9, 0, 0))",
            outcome,
            day,
        )

    assert alembic("upgrade", "head").returncode == 0

    rows = execute(
        "SELECT email, (last_signed_in_at AT TIME ZONE 'UTC')::text FROM users ORDER BY email"
    )
    assert rows == [("a@example.com", "2026-12-02 09:00:00"), ("b@example.com", None)]
