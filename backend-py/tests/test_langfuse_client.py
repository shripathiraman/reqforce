from __future__ import annotations

import hashlib
import json
from typing import Any

import httpx
import pytest
from src import langfuse_client
from src.langfuse_client import (
    LOCAL_TEMPLATES,
    PUBLISHED,
    _is_placeholder,
    initialize_langfuse,
    parse_prompt_overrides,
    sign_trace_id,
    verify_trace_id,
)


def test_placeholder_detection() -> None:
    assert _is_placeholder("") is True
    assert _is_placeholder("pk-lf-...") is True
    assert _is_placeholder("sk-lf-your-key-here") is True
    assert _is_placeholder("lf-pk-reqforge-local-0000000001") is False


def test_hmac_trace_signing() -> None:
    sig = sign_trace_id("trace-123")
    assert verify_trace_id("trace-123", sig) is True
    assert verify_trace_id("trace-999", sig) is False
    assert verify_trace_id("trace-123", "bad-sig") is False


def test_parse_prompt_overrides() -> None:
    parsed = parse_prompt_overrides("chatbot_system=candidate,requirement_parser_system@4")
    assert parsed == {
        "chatbot_system": {"label": "candidate"},
        "requirement_parser_system": {"version": 4},
    }
    with pytest.raises(ValueError):
        parse_prompt_overrides("invalid format!")


# ── Prompts at startup ───────────────────────────────────────────────

# The first version of the parser prompt, from 2026-12-28
FIRST = (
    "You are a Senior QA Business Analyst. Extract structured requirements, "
    "module, preconditions, and atomic acceptance criteria from the Jira ticket."
)
PARSER = "requirement_parser_system"


class FakeLangfuse:
    """The production prompts of a Langfuse server, over HTTP and through its SDK."""

    def __init__(self, **prompts: str) -> None:
        self.prompts = prompts
        self.status = 200

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if "/prompts/" not in path:
            return httpx.Response(200, json={"data": [], "id": "1"})
        name = path.rsplit("/", 1)[1]
        if self.status != 200:
            return httpx.Response(self.status)
        if name not in self.prompts:
            return httpx.Response(404, json={"message": "Prompt not found"})
        return httpx.Response(200, text=json.dumps({"name": name, "prompt": self.prompts[name]}))

    def create_prompt(self, *, name: str, prompt: str, labels: list[str], **_: Any) -> None:
        assert labels == ["production"]
        self.prompts[name] = prompt


async def start(langfuse: FakeLangfuse, monkeypatch: pytest.MonkeyPatch) -> None:
    connect = httpx.AsyncClient

    async def no_wait(_seconds: float) -> None:
        return None

    monkeypatch.setattr(
        langfuse_client.httpx,
        "AsyncClient",
        lambda **options: connect(transport=httpx.MockTransport(langfuse), **options),
    )
    monkeypatch.setattr(langfuse_client.settings, "langfuse_public_key", "lf-pk-test")
    monkeypatch.setattr(langfuse_client.settings, "langfuse_secret_key", "lf-sk-test")
    monkeypatch.setattr(langfuse_client, "get_langfuse_client", lambda: langfuse)
    monkeypatch.setattr(langfuse_client.asyncio, "sleep", no_wait)
    await initialize_langfuse()


async def test_missing_prompts_are_added(monkeypatch: pytest.MonkeyPatch) -> None:
    langfuse = FakeLangfuse()

    await start(langfuse, monkeypatch)

    assert langfuse.prompts == LOCAL_TEMPLATES


async def test_an_old_prompt_from_the_code_is_replaced(monkeypatch: pytest.MonkeyPatch) -> None:
    langfuse = FakeLangfuse(**{PARSER: FIRST})

    await start(langfuse, monkeypatch)

    assert langfuse.prompts[PARSER] == LOCAL_TEMPLATES[PARSER]


async def test_a_prompt_that_a_person_wrote_stays(monkeypatch: pytest.MonkeyPatch) -> None:
    langfuse = FakeLangfuse(**{PARSER: f"{FIRST} Answer in French."})

    await start(langfuse, monkeypatch)

    assert langfuse.prompts[PARSER] == f"{FIRST} Answer in French."


async def test_nothing_is_written_when_langfuse_has_a_problem(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    langfuse = FakeLangfuse(**{PARSER: FIRST})
    langfuse.status = 500

    await start(langfuse, monkeypatch)

    assert langfuse.prompts == {PARSER: FIRST}


def test_every_prompt_in_the_code_is_known_as_published() -> None:
    current = {
        name: hashlib.sha256(text.encode()).hexdigest() for name, text in LOCAL_TEMPLATES.items()
    }

    assert current == {name: hashes[-1] for name, hashes in PUBLISHED.items()}, (
        "Add the hash of the new text to PUBLISHED in src/langfuse_client.py"
    )
