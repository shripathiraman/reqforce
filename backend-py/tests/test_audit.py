"""The spec is docs/specs/audit-log.md."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any
from uuid import UUID, uuid4

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn
from tests.fake_llm import Execute

API = "/api/v1"
Headers = dict[str, str]
Logs = Callable[..., Awaitable[list[dict[str, Any]]]]


@pytest.fixture
async def boss(sign_in: SignIn) -> Headers:
    return await sign_in("Boss", "admin")


@pytest.fixture
def logs(migrated_client: AsyncClient, boss: Headers) -> Logs:
    """The audit log without sign-ins, oldest first."""

    async def run(**filters: str) -> list[dict[str, Any]]:
        reply = await migrated_client.get(
            f"{API}/audit/logs", params={"pageSize": "100", **filters}, headers=boss
        )
        assert reply.status_code == 200, reply.text
        return [row for row in reply.json()["data"] if row["actionType"] != "login"][::-1]

    return run


def kinds(rows: list[dict[str, Any]]) -> list[tuple[str, str]]:
    return [(row["entityType"], row["actionType"]) for row in rows]


@pytest.fixture
def test_case(execute: Execute) -> Callable[[], UUID]:
    def run() -> UUID:
        case = uuid4()
        execute(
            "INSERT INTO test_cases (id, ticket_id, title, type) VALUES (%s, %s, 'Log in', 'positive')",
            case,
            uuid4(),
        )
        execute(
            "INSERT INTO test_steps (test_case_id, step_number, action, expected_result)"
            " VALUES (%s, 1, 'Click', 'Done')",
            case,
        )
        return case

    return run


async def test_changes_to_a_user_are_recorded_with_who_and_what(
    migrated_client: AsyncClient, boss: Headers, logs: Logs
) -> None:
    created = await migrated_client.post(
        f"{API}/users",
        json={"name": "Tess", "email": "tess@example.com", "role": "viewer"},
        headers=boss,
    )
    user = created.json()["id"]
    agent = {**boss, "User-Agent": "Test browser"}
    await migrated_client.patch(f"{API}/users/{user}", json={"role": "qa_lead"}, headers=agent)
    await migrated_client.post(f"{API}/users/{user}/reset-password", headers=boss)
    await migrated_client.delete(f"{API}/users/{user}", headers=boss)

    rows = await logs()

    assert kinds(rows) == [
        ("user", "user_create"),
        ("user", "user_update"),
        ("user", "password_changed"),
        ("user", "user_update"),
    ]
    assert {row["entityId"] for row in rows} == {user}
    assert {(row["userName"], row["userRole"]) for row in rows} == {("Boss", "admin")}
    assert rows[0]["afterSnapshot"]["email"] == "tess@example.com"
    assert (rows[1]["beforeSnapshot"], rows[1]["afterSnapshot"]) == (
        {"role": "viewer"},
        {"role": "qa_lead"},
    )
    assert rows[1]["userAgent"] == "Test browser"
    assert rows[1]["ipAddress"]
    assert rows[3]["afterSnapshot"] == {"status": "deleted"}


async def test_no_secret_reaches_the_audit_log(
    migrated_client: AsyncClient, boss: Headers, logs: Logs, execute: Execute
) -> None:
    keys = {"primary": {"provider": "openai", "apiKey": "sk-secret-1"}}
    await migrated_client.patch(f"{API}/settings/llm", json=keys, headers=boss)
    await migrated_client.patch(
        f"{API}/settings/jira", json={"serviceAccountToken": "jira-secret-2"}, headers=boss
    )
    await migrated_client.post(
        f"{API}/profile/me/llm-keys", json={"primaryLlmApiKey": "sk-secret-3"}, headers=boss
    )
    await migrated_client.patch(
        f"{API}/profile/me/password",
        json={"currentPassword": "Correct-horse-1", "newPassword": "Correct-horse-2"},
        headers=boss,
    )

    rows = await logs()

    assert kinds(rows) == [
        ("configuration", "config_change"),
        ("configuration", "config_change"),
        ("user", "user_update"),
        ("user", "password_changed"),
    ]
    assert [row["entityId"] for row in rows[:2]] == ["LLM Orchestration", "Workspace Setting"]
    assert rows[0]["afterSnapshot"]["value"]["primary"]["apiKey"] == "******** (new)"
    stored = str(rows)
    [(password, llm_key)] = execute("SELECT password_hash, primary_llm_api_key FROM users")
    [(jira,)] = execute(
        "SELECT value->>'serviceAccountToken' FROM app_configs WHERE key LIKE 'jira_w%%'"
    )
    for secret in ("sk-secret", "jira-secret", "Correct-horse", password, llm_key, jira):
        assert secret not in stored


async def test_a_key_that_stays_the_same_is_not_shown_as_new(
    migrated_client: AsyncClient, boss: Headers, logs: Logs
) -> None:
    jira = f"{API}/settings/jira"
    await migrated_client.patch(jira, json={"serviceAccountToken": "secret"}, headers=boss)
    await migrated_client.patch(jira, json={"enabled": True}, headers=boss)

    last = (await logs())[-1]

    assert last["afterSnapshot"]["value"]["serviceAccountToken"] == "********"
    assert last["beforeSnapshot"]["value"]["enabled"] is False


async def test_the_work_on_test_cases_is_recorded(
    migrated_client: AsyncClient, boss: Headers, logs: Logs, test_case: Callable[[], UUID]
) -> None:
    first, second = test_case(), test_case()
    cases = f"{API}/test-cases"
    step = {"stepNumber": 1, "action": "Press", "expectedResult": "Done"}
    await migrated_client.patch(
        f"{cases}/{first}", json={"title": "Sign in", "steps": [step]}, headers=boss
    )
    await migrated_client.post(f"{cases}/{first}/approve", headers=boss)
    await migrated_client.post(
        f"{cases}/bulk-action",
        json={"action": "reject", "testCaseIds": [str(second)], "reason": "Twice"},
        headers=boss,
    )

    rows = await logs(entityType="test_case")

    assert [row["actionType"] for row in rows] == ["edit", "edit", "approve", "reject"]
    assert rows[-1]["afterSnapshot"] == {"status": "rejected", "rejection_reason": "Twice"}
    changes = [(row["beforeSnapshot"], row["afterSnapshot"]) for row in rows[:2]]
    assert ({"title": "Log in"}, {"title": "Sign in"}) in changes
    [steps] = [after["steps"] for _, after in changes if "steps" in after]
    assert steps[0]["action"] == "Press"


async def test_exports_templates_and_projects_are_recorded(
    migrated_client: AsyncClient, boss: Headers, logs: Logs, test_case: Callable[[], UUID]
) -> None:
    test_case()
    member = (await migrated_client.get(f"{API}/profile/me", headers=boss)).json()["id"]
    export = await migrated_client.post(f"{API}/export", json={"format": "csv"}, headers=boss)
    await migrated_client.delete(f"{API}/export/{export.json()['id']}", headers=boss)
    rule_sets = f"{API}/quality-rules/rule-sets"
    mine = {"name": "Mine", "checks": [], "projectIds": []}
    template = await migrated_client.post(rule_sets, json=mine, headers=boss)
    path = f"{rule_sets}/{template.json()['id']}"
    await migrated_client.put(path, json={**mine, "name": "Ours", "version": 1}, headers=boss)
    await migrated_client.delete(path, headers=boss)
    projects = f"{API}/jira/projects"
    await migrated_client.post(projects, json={"projectKey": "DM"}, headers=boss)
    await migrated_client.post(f"{projects}/DM/members", json={"userId": member}, headers=boss)
    await migrated_client.delete(f"{projects}/DM/members/{member}", headers=boss)

    rows = await logs()

    assert kinds(rows) == [
        ("export", "export"),
        ("export", "delete"),
        ("template", "template_create"),
        ("template", "template_update"),
        ("template", "template_delete"),
        ("configuration", "config_change"),
        ("configuration", "config_change"),
        ("configuration", "config_change"),
    ]
    assert rows[5]["entityId"] == "jira_project:DM"
    assert rows[6]["afterSnapshot"]["user_id"] == member


async def test_scoring_rules_and_their_rollback_are_recorded(
    migrated_client: AsyncClient, boss: Headers, logs: Logs, execute: Execute
) -> None:
    project = await migrated_client.post(
        f"{API}/jira/projects", json={"projectKey": "DM"}, headers=boss
    )
    path = f"{API}/projects/{project.json()['id']}/scoring-config"
    [(template,)] = execute("SELECT id::text FROM scoring_templates LIMIT 1")
    created = await migrated_client.post(path, json={"templateId": template}, headers=boss)
    assert created.status_code == 201, created.text
    change = {"templateId": template, "customPrompt": "Be strict"}
    await migrated_client.put(path, json=change, headers=boss)
    versions = (await migrated_client.get(f"{path}/history", headers=boss)).json()
    await migrated_client.post(
        f"{path}/rollback", json={"versionId": versions[-1]["id"]}, headers=boss
    )

    rows = await logs(entityType="scoring_config")

    assert [row["actionType"] for row in rows] == [
        "scoring_config_update",
        "scoring_config_update",
        "scoring_config_rollback",
    ]
    assert rows[1]["afterSnapshot"] == {"custom_prompt": "Be strict"}


async def test_a_refused_change_leaves_no_entry(
    migrated_client: AsyncClient, boss: Headers, logs: Logs
) -> None:
    missing = await migrated_client.patch(
        f"{API}/users/{uuid4()}", json={"role": "admin"}, headers=boss
    )

    assert missing.status_code == 404
    assert await logs() == []


async def test_the_cards_and_dates_of_the_audit_pages(
    migrated_client: AsyncClient, boss: Headers, logs: Logs, execute: Execute
) -> None:
    await migrated_client.post(
        f"{API}/users", json={"name": "Tess", "email": "tess@example.com"}, headers=boss
    )
    stats = await migrated_client.get(
        f"{API}/audit/logs/stats", params={"entityType": "user"}, headers=boss
    )
    [(today,)] = execute("SELECT (now() AT TIME ZONE 'utc')::date::text")

    # The card "New Users Today"
    assert stats.json()["configChangesToday"] == 1
    # The page sends the day only, and means all of it
    assert len(await logs(startDate=today, endDate=today)) == 1
