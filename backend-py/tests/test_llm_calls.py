"""The spec is docs/specs/llm-calls.md. Prices are from the providers' price pages."""

from __future__ import annotations

import json
from collections.abc import AsyncGenerator, Callable
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from httpx import AsyncClient, ConnectError, MockTransport, Request, Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from src.config import settings
from src.identity.crypto import encrypt_token
from src.main import app
from src.platform.llm import tracing
from src.platform.llm.errors import (
    LlmBudgetExceededError,
    LlmNotConfiguredError,
    LlmUnavailableError,
)
from src.platform.llm.service import LlmCall, LlmService
from src.platform.settings.llm import get_llm_http_client
from src.platform.token_usage.models import TokenUsageActionType
from tests.conftest import SignIn, connect

GROQ = "api.groq.com"
OPENAI = "api.openai.com"
GEMINI = "generativelanguage.googleapis.com"


def answer(content: str = "Hello", tokens: tuple[int, int] = (1000, 200), **more: Any) -> Response:
    prompt, completion = tokens
    return Response(
        200,
        json={
            "id": "1",
            "object": "chat.completion",
            "created": 1,
            "model": "served-model",
            "choices": [
                {
                    "index": 0,
                    "finish_reason": more.get("finish_reason", "stop"),
                    "message": {"role": "assistant", "content": content},
                }
            ],
            "usage": {
                "prompt_tokens": prompt,
                "completion_tokens": completion,
                "total_tokens": more.get("total", prompt + completion),
                "prompt_tokens_details": {"cached_tokens": more.get("cached", 0)},
            },
        },
    )


def refusal(status: int) -> Response:
    return Response(status, json={"error": {"message": "provider detail"}})


class Provider:
    """Stands in for all providers. Answers from a list per host, then with "Hello"."""

    def __init__(self) -> None:
        self.answers: dict[str, list[Response | Exception]] = {}
        self.requests: list[Request] = []

    def __call__(self, request: Request) -> Response:
        self.requests.append(request)
        queue = self.answers.get(request.url.host)
        reply = queue.pop(0) if queue else answer()
        if isinstance(reply, Exception):
            raise reply
        return reply

    @property
    def hosts(self) -> list[str]:
        return [request.url.host for request in self.requests]

    def body(self, index: int = 0) -> dict[str, Any]:
        body: dict[str, Any] = json.loads(self.requests[index].content)
        return body


@pytest.fixture
def provider() -> Provider:
    return Provider()


@pytest.fixture
def waits() -> list[float]:
    return []


Execute = Callable[..., list[tuple[Any, ...]]]


@pytest.fixture
def execute(empty_database: str) -> Execute:
    def run(query: str, *values: object) -> list[tuple[Any, ...]]:
        with connect(empty_database) as connection:
            cursor = connection.execute(query, values)  # type: ignore[arg-type]
            return cursor.fetchall() if cursor.description else []

    return run


@pytest.fixture
async def service(
    migrated_client: AsyncClient,
    empty_database: str,
    execute: Execute,
    provider: Provider,
    waits: list[float],
) -> AsyncGenerator[LlmService, None]:
    engine = create_async_engine(settings.database_url.rsplit("/", 1)[0] + f"/{empty_database}")

    async def wait(seconds: float) -> None:
        waits.append(seconds)

    configure(execute)
    async with AsyncClient(transport=MockTransport(provider)) as http:
        sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        yield LlmService(sessions, http, sleep=wait)
    await engine.dispose()


def save(execute: Execute, key: str, value: dict[str, Any]) -> None:
    execute(
        "INSERT INTO app_configs (key, value) VALUES (%s, %s)"
        " ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        key,
        json.dumps(value),
    )


def slot(provider: str, key: str, simple: str, large: str) -> dict[str, str]:
    return {
        "provider": provider,
        "apiKey": encrypt_token(key) if key else "",
        "simpleModel": simple,
        "largeModel": large,
    }


def configure(
    execute: Execute, groq_key: str = "groq-key", openai_key: str = "openai-key", **more: Any
) -> None:
    value = {
        "primary": slot("groq", groq_key, "openai/gpt-oss-20b", "openai/gpt-oss-120b"),
        "fallback": slot("openai", openai_key, "gpt-6-luna", "gpt-6.2-sol"),
        **more,
    }
    save(execute, "llm_config", value)


@pytest.fixture
async def call(sign_in: SignIn, service: LlmService, execute: Execute) -> LlmCall:
    await sign_in("Tess", "qa_tester")
    [(user_id,)] = execute("SELECT id FROM users")
    return LlmCall(
        user_id=user_id,
        role="qa_tester",
        workflow="requirementParsing",
        action=TokenUsageActionType.PARSING,
    )


def usage(execute: Execute) -> list[tuple[Any, ...]]:
    return [
        (provider, model, status, tokens_in, tokens_out, float(cost))
        for provider, model, status, tokens_in, tokens_out, cost in execute(
            "SELECT provider::text, model, status::text, input_tokens, output_tokens, cost_euro"
            " FROM token_usage ORDER BY created_at"
        )
    ]


def spend(execute: Execute, user_id: UUID, cost: float, days_ago: int = 0) -> None:
    execute(
        "INSERT INTO token_usage (user_id, provider, model, action_type, input_tokens,"
        " output_tokens, cost_euro, latency_ms, status, created_at)"
        " VALUES (%s, 'groq', 'm', 'parsing', 1, 1, %s, 1, 'success', %s)",
        user_id,
        cost,
        datetime.now(UTC).replace(tzinfo=None) - timedelta(days=days_ago),
    )


def other_user(execute: Execute) -> UUID:
    [(user_id,)] = execute(
        "INSERT INTO users (name, email, password_hash, role)"
        " VALUES ('Olga', 'olga@example.com', 'x', 'admin') RETURNING id"
    )
    return UUID(str(user_id))


# ── The call ─────────────────────────────────────────────────────────


async def test_a_call_is_answered_by_the_primary_provider_and_recorded_with_its_cost(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    result = await service.complete(call, system="Be brief.", prompt="Say hello")

    assert (result.content, result.provider, result.model) == (
        "Hello",
        "groq",
        "openai/gpt-oss-20b",
    )
    [request] = provider.requests
    assert str(request.url) == "https://api.groq.com/openai/v1/chat/completions"
    assert request.headers["Authorization"] == "Bearer groq-key"
    body = provider.body()
    assert body["model"] == "openai/gpt-oss-20b"
    assert body["messages"] == [
        {"role": "system", "content": "Be brief."},
        {"role": "user", "content": "Say hello"},
    ]
    assert body["temperature"] == 0.1
    # 1,000 tokens at $0.17 and 200 at $0.36 per million
    assert usage(execute) == [("groq", "openai/gpt-oss-20b", "success", 1000, 200, 0.000242)]
    assert result.cost_eur == pytest.approx(0.000242)


async def test_cached_input_is_cheaper_and_hidden_thinking_is_paid_as_output(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    configure(execute, groq_key="")
    # 1,000 in, of which 400 cached. 1,500 in total means 500 out, not 200.
    provider.answers[OPENAI] = [answer(cached=400, total=1500)]

    await service.complete(call, system="s", prompt="p")

    # 600 at $0.10, 400 at $0.01 and 500 at $0.50 per million
    assert usage(execute) == [("openai", "gpt-6-luna", "success", 1000, 500, 0.000314)]


async def test_generation_uses_the_large_model_unless_the_workflow_names_one(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    generation = LlmCall(
        user_id=call.user_id,
        role=call.role,
        workflow="testCaseGeneration",
        action=TokenUsageActionType.GENERATION,
    )
    await service.complete(generation, system="s", prompt="p")
    configure(execute, testCaseGeneration={"primaryModel": "my-model"})
    await service.complete(generation, system="s", prompt="p")

    assert [provider.body(0)["model"], provider.body(1)["model"]] == [
        "openai/gpt-oss-120b",
        "my-model",
    ]


async def test_gemini_is_called_through_its_openai_address(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    configure(execute, primary=slot("gemini", "g-key", "gemini-3.5-flash-lite", "x"))

    await service.complete(call, system="s", prompt="p")

    assert str(provider.requests[0].url) == (
        "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    )
    # 1,000 at $0.30 and 200 at $2.50 per million
    assert usage(execute) == [("gemini", "gemini-3.5-flash-lite", "success", 1000, 200, 0.0008)]


async def test_a_personal_key_wins(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    execute("UPDATE users SET primary_llm_api_key = %s", encrypt_token("my-own-key"))

    await service.complete(call, system="s", prompt="p")

    assert provider.requests[0].headers["Authorization"] == "Bearer my-own-key"


async def test_without_any_key_the_error_says_what_to_do(
    service: LlmService, call: LlmCall, execute: Execute
) -> None:
    configure(execute, groq_key="", openai_key="")

    with pytest.raises(LlmNotConfiguredError, match="Admin > LLM Orchestration"):
        await service.complete(call, system="s", prompt="p")


# ── Failures ─────────────────────────────────────────────────────────


async def test_a_busy_provider_is_tried_again_after_a_growing_wait(
    service: LlmService,
    call: LlmCall,
    provider: Provider,
    execute: Execute,
    waits: list[float],
) -> None:
    provider.answers[GROQ] = [refusal(503), refusal(429), answer("Finally")]

    result = await service.complete(call, system="s", prompt="p")

    assert result.content == "Finally"
    assert provider.hosts == [GROQ, GROQ, GROQ]
    # 1 second, then 2 seconds doubled for the rate limit
    assert waits == [1.0, 4.0]
    assert [row[2] for row in usage(execute)] == ["failed", "failed", "success"]


async def test_the_fallback_provider_takes_over_when_the_retries_are_used_up(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    provider.answers[GROQ] = [refusal(500), ConnectError("down"), refusal(500)]

    result = await service.complete(call, system="s", prompt="p")

    assert (result.provider, result.model) == ("openai", "gpt-6-luna")
    assert provider.hosts == [GROQ, GROQ, GROQ, OPENAI]


async def test_a_refused_key_goes_to_the_fallback_at_once(
    service: LlmService, call: LlmCall, provider: Provider, waits: list[float]
) -> None:
    provider.answers[GROQ] = [refusal(401)]

    await service.complete(call, system="s", prompt="p")

    assert provider.hosts == [GROQ, OPENAI]
    assert waits == []


async def test_when_both_providers_fail_the_error_names_the_reasons(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    provider.answers = {GROQ: [refusal(401)], OPENAI: [refusal(404)]}

    with pytest.raises(LlmUnavailableError) as error:
        await service.complete(call, system="s", prompt="p")

    assert "Groq refused the API key" in error.value.message
    assert "OpenAI does not offer the model gpt-6-luna" in error.value.message
    assert [row[2] for row in usage(execute)] == ["failed", "failed"]


async def test_a_slow_provider_is_cut_off_and_recorded_as_a_timeout(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    configure(execute, openai_key="", requirementParsing={"timeoutMs": 50, "retryCount": 0})

    async def never(_request: Request) -> Response:
        import asyncio

        await asyncio.sleep(5)
        return answer()

    service.http = AsyncClient(transport=MockTransport(never))
    with pytest.raises(LlmUnavailableError, match="did not answer in time"):
        await service.complete(call, system="s", prompt="p")

    assert [row[2] for row in usage(execute)] == ["timeout"]


async def test_an_answer_that_was_cut_off_is_a_failure_but_is_paid_for(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    provider.answers[GROQ] = [answer("Hal", finish_reason="length")]

    result = await service.complete(call, system="s", prompt="p")

    assert result.provider == "openai"
    assert usage(execute)[0][2:] == ("failed", 1000, 200, 0.000242)


# ── Structured answers ───────────────────────────────────────────────


class Verdict(BaseModel):
    score: int


async def test_a_structured_answer_is_validated(
    service: LlmService, call: LlmCall, provider: Provider
) -> None:
    provider.answers[GROQ] = [answer('```json\n{"score": 7}\n```')]

    verdict, result = await service.complete_structured(call, "Rate it.", "Ticket", Verdict)

    assert verdict == Verdict(score=7)
    assert result.provider == "groq"
    body = provider.body()
    assert body["response_format"] == {"type": "json_object"}
    # OpenAI and Groq refuse JSON mode when the messages do not mention JSON
    assert "JSON" in body["messages"][0]["content"]
    assert '"score"' in body["messages"][0]["content"]


async def test_a_wrong_answer_is_sent_back_with_what_was_wrong(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    provider.answers[GROQ] = [answer('{"score": "high"}'), answer('{"score": 3}')]

    verdict, _ = await service.complete_structured(call, "Rate it.", "Ticket", Verdict)

    assert verdict.score == 3
    correction = provider.body(1)["messages"][-1]["content"]
    assert "score" in correction and "valid integer" in correction
    assert len(usage(execute)) == 2


# ── Budget ───────────────────────────────────────────────────────────


async def test_the_daily_limit_of_the_user_blocks_the_call(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    spend(execute, call.user_id, 1.0)

    with pytest.raises(LlmBudgetExceededError, match="daily limit"):
        await service.complete(call, system="s", prompt="p")

    assert provider.requests == []


async def test_a_new_day_starts_with_a_new_daily_limit(
    service: LlmService, call: LlmCall, execute: Execute
) -> None:
    spend(execute, call.user_id, 1.0, days_ago=1)

    assert (await service.complete(call, system="s", prompt="p")).content == "Hello"


async def test_a_used_up_budget_blocks_the_call_when_set_to_stop(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    save(execute, "budget_config", {"exhaustionBehavior": "hard_stop"})
    spend(execute, other_user(execute), 25.0)

    with pytest.raises(LlmBudgetExceededError, match="monthly AI budget"):
        await service.complete(call, system="s", prompt="p")

    assert provider.requests == []


async def test_a_used_up_budget_leaves_only_groq(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    configure(
        execute,
        primary=slot("openai", "openai-key", "gpt-6-luna", "gpt-6.2-sol"),
        fallback=slot("groq", "groq-key", "openai/gpt-oss-20b", "openai/gpt-oss-120b"),
    )
    spend(execute, other_user(execute), 25.0)

    result = await service.complete(call, system="s", prompt="p")

    assert (result.provider, provider.hosts) == ("groq", [GROQ])


async def test_a_used_up_budget_blocks_the_call_when_groq_has_no_key(
    service: LlmService, call: LlmCall, provider: Provider, execute: Execute
) -> None:
    configure(execute, groq_key="")
    spend(execute, other_user(execute), 25.0)

    with pytest.raises(LlmBudgetExceededError, match="monthly AI budget"):
        await service.complete(call, system="s", prompt="p")

    assert provider.requests == []


async def test_admins_are_told_once_when_the_alert_threshold_is_passed(
    service: LlmService, call: LlmCall, execute: Execute
) -> None:
    admin = other_user(execute)
    spend(execute, admin, 19.9999)  # The threshold is 80% of 25

    await service.complete(call, system="s", prompt="p")
    await service.complete(call, system="s", prompt="p")

    rows = execute("SELECT user_id, type::text, message FROM notifications")
    assert [(user, kind) for user, kind, _ in rows] == [(admin, "budget_alert")]
    assert "80%" in rows[0][2]


# ── Langfuse ─────────────────────────────────────────────────────────


class FakeLangfuse:
    def __init__(self) -> None:
        self.traces: list[dict[str, Any]] = []
        self.generations: list[dict[str, Any]] = []

    def trace(self, **fields: Any) -> None:
        self.traces.append(fields)

    def generation(self, **fields: Any) -> None:
        self.generations.append(fields)


async def test_a_call_is_traced_with_its_prompt_answer_and_cost(
    service: LlmService, call: LlmCall, monkeypatch: pytest.MonkeyPatch
) -> None:
    langfuse = FakeLangfuse()
    monkeypatch.setattr(tracing, "get_langfuse_client", lambda: langfuse)

    result = await service.complete(call, system="Be brief.", prompt="Say hello")

    [trace], [generation] = langfuse.traces, langfuse.generations
    assert result.trace_id == trace["id"] == generation["trace_id"]
    assert (trace["name"], trace["user_id"]) == ("parsing", str(call.user_id))
    assert generation["model"] == "openai/gpt-oss-20b"
    assert generation["output"] == "Hello"
    assert generation["usage_details"] == {"input": 1000, "output": 200}
    assert generation["metadata"]["costEuro"] == pytest.approx(0.000242)


async def test_the_call_works_when_langfuse_does_not(
    service: LlmService, call: LlmCall, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Broken:
        def trace(self, **_fields: Any) -> None:
            raise RuntimeError("down")

    monkeypatch.setattr(tracing, "get_langfuse_client", Broken)

    assert (await service.complete(call, system="s", prompt="p")).content == "Hello"


# ── The test button ──────────────────────────────────────────────────


async def test_the_workflow_test_makes_a_real_call_to_each_provider(
    migrated_client: AsyncClient,
    sign_in: SignIn,
    service: LlmService,
    provider: Provider,
    execute: Execute,
) -> None:
    provider.answers[OPENAI] = [refusal(404)]

    async def fake_http() -> AsyncGenerator[AsyncClient, None]:
        async with AsyncClient(transport=MockTransport(provider)) as client:
            yield client

    admin = await sign_in("Ada", "admin")
    app.dependency_overrides[get_llm_http_client] = fake_http
    response = await migrated_client.post(
        "/api/v1/settings/llm/test-workflow",
        json={"workflow": "requirementParsing"},
        headers=admin,
    )
    del app.dependency_overrides[get_llm_http_client]

    result = response.json()
    assert result["primary"] == {
        "success": True,
        "message": "Groq answered",
        "provider": "groq",
        "model": "openai/gpt-oss-20b",
    }
    assert result["fallback"]["success"] is False
    assert result["fallback"]["message"] == "OpenAI does not offer the model gpt-6-luna"
    assert sorted(row[2] for row in usage(execute)) == ["failed", "success"]


async def test_retired_models_are_read_as_their_replacements(
    migrated_client: AsyncClient, sign_in: SignIn, execute: Execute
) -> None:
    save(
        execute,
        "llm_settings",
        {
            "primary": slot("groq", "", "llama-3.1-8b-instant", "llama-3.3-70b-versatile"),
            "fallback": slot("openai", "", "gpt-4o-mini", "gpt-4o"),
            "smartHelper": {"primaryModel": "llama-3.3-70b-versatile"},
        },
    )

    config = (
        await migrated_client.get("/api/v1/settings/llm", headers=await sign_in("Ada", "admin"))
    ).json()

    assert (config["primary"]["simpleModel"], config["primary"]["largeModel"]) == (
        "openai/gpt-oss-20b",
        "openai/gpt-oss-120b",
    )
    assert (config["fallback"]["simpleModel"], config["fallback"]["largeModel"]) == (
        "gpt-6-luna",
        "gpt-6.2-sol",
    )
    assert config["smartHelper"]["primaryModel"] == "openai/gpt-oss-120b"
