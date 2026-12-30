"""The contract is `frontend/src/hooks/useSettings.ts` and the legacy settings.service.ts."""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator
from typing import Any

import pytest
from httpx import AsyncClient, MockTransport, Request, Response
from src.identity.crypto import decrypt_token, encrypt_token
from src.main import app
from src.platform.settings.llm import get_llm_http_client
from tests.conftest import SignIn, connect

URL = "/api/v1/settings"
# Not real keys
KEY = "test-groq-key-1234567890"
MASKED = "********************7890"


@pytest.fixture
async def admin(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "admin")


def save_row(database: str, key: str, value: dict[str, Any]) -> None:
    with connect(database) as connection:
        connection.execute(
            "INSERT INTO app_configs (key, value) VALUES (%s, %s)", (key, json.dumps(value))
        )


def saved_rows(database: str) -> dict[str, Any]:
    with connect(database) as connection:
        return dict(connection.execute("SELECT key, value FROM app_configs").fetchall())


def llm_form(primary_key: str, provider: str = "groq") -> dict[str, Any]:
    """What the LLM page sends when an admin saves it."""
    return {
        "primary": {
            "provider": provider,
            "simpleModel": "simple",
            "largeModel": "large",
            "apiKey": primary_key,
        },
        "fallback": {
            "provider": "openai",
            "simpleModel": "gpt-4o-mini",
            "largeModel": "gpt-4o",
            "apiKey": "",
        },
        "maxConcurrency": 3,
    }


# ── LLM ──────────────────────────────────────────────────────────────


async def test_the_llm_page_starts_with_the_factory_settings(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    config = (await migrated_client.get(f"{URL}/llm", headers=admin)).json()

    assert config["primary"] == {
        "provider": "groq",
        "apiKey": "",
        "simpleModel": "llama-3.1-8b-instant",
        "largeModel": "llama-3.3-70b-versatile",
    }
    assert config["fallback"]["provider"] == "openai"
    assert {
        name: (config[name]["temperature"], config[name]["maxTokens"], config[name]["timeoutMs"])
        for name in (
            "requirementParsing",
            "requirementScoring",
            "testCaseGeneration",
            "deepevalEvaluation",
            "smartHelper",
            "intentClassification",
        )
    } == {
        "requirementParsing": (0.1, 1024, 15000),
        "requirementScoring": (0.1, 1200, 20000),
        "testCaseGeneration": (0.3, 4096, 60000),
        "deepevalEvaluation": (0.0, 1024, 30000),
        "smartHelper": (0.5, 2048, 30000),
        "intentClassification": (0.2, 256, 10000),
    }


async def test_an_api_key_is_encrypted_and_survives_the_next_save(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    first = await migrated_client.patch(f"{URL}/llm", json=llm_form(KEY), headers=admin)
    second = await migrated_client.patch(
        f"{URL}/llm", json=llm_form(first.json()["primary"]["apiKey"]), headers=admin
    )

    assert first.json()["primary"]["apiKey"] == second.json()["primary"]["apiKey"] == MASKED
    assert second.json()["maxConcurrency"] == 3
    rows = saved_rows(empty_database)
    assert KEY not in json.dumps(rows)
    assert decrypt_token(rows["llm_config"]["primary"]["apiKey"]) == KEY


async def test_a_kept_key_is_not_used_for_another_provider(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    await migrated_client.patch(f"{URL}/llm", json=llm_form(KEY), headers=admin)

    changed = await migrated_client.patch(
        f"{URL}/llm", json=llm_form(MASKED, provider="gemini"), headers=admin
    )

    assert changed.json()["primary"]["apiKey"] == ""


async def test_llm_settings_saved_by_nestjs_are_used_and_then_encrypted(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    tuning = {"temperature": 0.9, "maxTokens": 99, "timeoutMs": 1000}
    save_row(empty_database, "llm_settings", {**llm_form(KEY), "smartHelper": tuning})

    config = (await migrated_client.get(f"{URL}/llm", headers=admin)).json()
    await migrated_client.patch(f"{URL}/llm", json=llm_form(MASKED), headers=admin)

    assert (config["primary"]["apiKey"], config["maxConcurrency"]) == (MASKED, 3)
    assert (config["smartHelper"]["maxTokens"], config["smartHelper"]["topP"]) == (99, 1.0)
    rows = saved_rows(empty_database)
    assert decrypt_token(rows["llm_config"]["primary"]["apiKey"]) == KEY
    assert rows["llm_config"]["smartHelper"]["maxTokens"] == 99
    # The old row had the key in plain text
    assert KEY not in json.dumps(rows)


async def test_a_mask_that_replaced_the_key_is_not_a_key(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    """An earlier version of this API saved its own mask over the key."""
    save_row(empty_database, "llm_settings", llm_form(KEY))
    save_row(empty_database, "llm_config", llm_form("test...7890"))

    config = (await migrated_client.get(f"{URL}/llm", headers=admin)).json()

    assert config["primary"]["apiKey"] == MASKED


async def test_a_reset_removes_the_keys(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    save_row(empty_database, "llm_settings", llm_form(KEY))

    reset = await migrated_client.post(f"{URL}/llm/reset", headers=admin)

    config = (await migrated_client.get(f"{URL}/llm", headers=admin)).json()
    assert reset.json() == config
    assert (config["primary"]["apiKey"], config["maxConcurrency"]) == ("", 5)


async def test_the_banner_shows_which_providers_have_a_key(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    await migrated_client.patch(f"{URL}/llm", json=llm_form(KEY), headers=admin)

    statuses = await migrated_client.get(f"{URL}/llm/provider-statuses", headers=admin)

    assert statuses.json() == [
        {"provider": "openai", "label": "OpenAI", "connected": False},
        {"provider": "groq", "label": "Groq", "connected": True},
        {"provider": "gemini", "label": "Google Gemini", "connected": False},
        {"provider": "anthropic", "label": "Anthropic", "connected": False},
    ]


async def test_a_workflow_test_reports_both_providers(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    form = llm_form("")
    form["smartHelper"] = {"primaryModel": "special"}
    await migrated_client.patch(f"{URL}/llm", json=form, headers=admin)

    result = await migrated_client.post(
        f"{URL}/llm/test-workflow", json={"workflow": "smartHelper"}, headers=admin
    )

    assert result.json() == {
        "primary": {
            "success": False,
            "message": "No API key configured for primary provider (groq)",
            "provider": "groq",
            "model": "special",
        },
        "fallback": {
            "success": False,
            "message": "No API key configured for fallback provider (openai)",
            "provider": "openai",
            "model": "gpt-4o-mini",
        },
    }


@pytest.mark.parametrize(
    ("provider", "host", "header"),
    [
        ("openai", "api.openai.com", "Authorization"),
        ("groq", "api.groq.com", "Authorization"),
        ("gemini", "generativelanguage.googleapis.com", "Authorization"),
        ("anthropic", "api.anthropic.com", "x-api-key"),
    ],
)
async def test_a_key_is_checked_with_its_provider(
    migrated_client: AsyncClient, admin: dict[str, str], provider: str, host: str, header: str
) -> None:
    def answer(request: Request) -> Response:
        valid = request.url.host == host and KEY in request.headers[header]
        return Response(200 if valid else 401)

    async def fake_provider() -> AsyncGenerator[AsyncClient, None]:
        async with AsyncClient(transport=MockTransport(answer)) as client:
            yield client

    app.dependency_overrides[get_llm_http_client] = fake_provider
    results = [
        await migrated_client.post(
            f"{URL}/llm/test-connection", json={"provider": provider, "apiKey": key}, headers=admin
        )
        for key in (KEY, "wrong")
    ]
    del app.dependency_overrides[get_llm_http_client]

    assert [r.json()["success"] for r in results] == [True, False]
    assert "refused the API key" in results[1].json()["message"]


# ── Budget ───────────────────────────────────────────────────────────

BUDGET = {
    "monthlyBudgetEur": 77,
    "alertThresholdPercent": 60,
    "allocation": {"generation": 50, "chatbot": 30, "parsing": 20},
}


async def test_the_saved_budget_is_the_limit_of_the_usage(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    with connect(empty_database) as database:
        for action, cost in (("generation", 7.7), ("parsing", 7.7)):
            database.execute(
                "INSERT INTO token_usage (user_id, action_type, provider, model, input_tokens,"
                " output_tokens, cost_euro, latency_ms, status)"
                " SELECT id, %s, 'groq', 'llama', 10, 10, %s, 5, 'success' FROM users",
                (action, cost),
            )

    saved = await migrated_client.patch(f"{URL}/budget", json=BUDGET, headers=admin)
    usage = (await migrated_client.get(f"{URL}/budget/usage", headers=admin)).json()

    assert saved.status_code == 200, saved.text
    assert BUDGET.items() <= saved.json().items()
    assert (usage["limit"], usage["totalCost"], usage["percentage"]) == (77, 15.4, 20)
    assert usage["currency"] == "EUR"
    assert usage["breakdown"]["parsing"] == {"cost": 7.7, "percent": 50}
    assert usage["breakdown"]["chatbot_query"] == {"cost": 0, "percent": 0}


async def test_an_allocation_must_add_up_to_100_percent(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    allocation = {"generation": 50, "chatbot": 30, "parsing": 30}

    response = await migrated_client.patch(
        f"{URL}/budget", json={**BUDGET, "allocation": allocation}, headers=admin
    )

    assert response.status_code == 422
    assert "must add up to 100%, got 110%" in response.text


@pytest.mark.parametrize(
    "value", [{"monthlyBudgetEur": 40}, {"monthlyBudgetEuro": 40}], ids=["page", "default"]
)
async def test_a_budget_saved_by_nestjs_is_used(
    migrated_client: AsyncClient,
    empty_database: str,
    admin: dict[str, str],
    value: dict[str, Any],
) -> None:
    save_row(empty_database, "budget_settings", value)

    budget = (await migrated_client.get(f"{URL}/budget", headers=admin)).json()

    assert budget["monthlyBudgetEur"] == 40
    assert budget["allocation"] == {"generation": 40, "chatbot": 40, "parsing": 20}


# ── Feature flags ────────────────────────────────────────────────────

FLAGS = {
    "bulk_operations": {
        "key": "bulk_operations",
        "name": "Bulk Operations",
        "description": "Act on many test cases",
        "enabled": False,
        "rollout": 100,
        "category": "core",
    }
}


async def test_flags_reach_every_user_but_only_an_admin_changes_them(
    migrated_client: AsyncClient, admin: dict[str, str], sign_in: SignIn
) -> None:
    viewer = await sign_in("Vera", "viewer")

    empty = await migrated_client.get(f"{URL}/feature-flags", headers=viewer)
    saved = await migrated_client.patch(
        f"{URL}/feature-flags", json={"flags": FLAGS}, headers=admin
    )
    seen = await migrated_client.get(f"{URL}/feature-flags", headers=viewer)
    refused = await migrated_client.patch(
        f"{URL}/feature-flags", json={"flags": FLAGS}, headers=viewer
    )

    assert empty.json()["flags"] == {}
    assert saved.json()["flags"] == seen.json()["flags"] == FLAGS
    assert seen.json()["lastUpdated"]
    assert refused.status_code == 403


async def test_flags_saved_by_nestjs_are_used_until_a_reset(
    migrated_client: AsyncClient, empty_database: str, admin: dict[str, str]
) -> None:
    save_row(empty_database, "feature_flags_settings", {"flags": FLAGS})

    before = await migrated_client.get(f"{URL}/feature-flags", headers=admin)
    reset = await migrated_client.post(f"{URL}/feature-flags/reset", headers=admin)
    after = await migrated_client.get(f"{URL}/feature-flags", headers=admin)

    assert before.json()["flags"] == FLAGS
    assert reset.json()["flags"] == after.json()["flags"] == {}


# ── Jira workspace ───────────────────────────────────────────────────


@pytest.mark.parametrize(
    ("url", "email", "token"),
    [
        ("jiraBaseUrl", "serviceAccountEmail", "serviceAccountToken"),
        ("baseUrl", "email", "apiTokenEncrypted"),
    ],
    ids=["nestjs", "earlier-fastapi"],
)
async def test_a_saved_jira_connection_is_used(
    migrated_client: AsyncClient,
    empty_database: str,
    admin: dict[str, str],
    url: str,
    email: str,
    token: str,
) -> None:
    save_row(
        empty_database,
        "jira_workspace_config",
        {
            url: "https://jira.example.com",
            email: "bot@example.com",
            token: encrypt_token("jira-token"),
        },
    )

    config = (await migrated_client.get(f"{URL}/jira", headers=admin)).json()
    changed = await migrated_client.patch(
        f"{URL}/jira",
        json={"serviceAccountEmail": "new@example.com", "serviceAccountToken": "********"},
        headers=admin,
    )

    assert (config["jiraBaseUrl"], config["serviceAccountEmail"], config["isConfigured"]) == (
        "https://jira.example.com",
        "bot@example.com",
        True,
    )
    assert (changed.json()["serviceAccountEmail"], changed.json()["isConfigured"]) == (
        "new@example.com",
        True,
    )
