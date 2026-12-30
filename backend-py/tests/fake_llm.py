"""Stands in for the AI providers, and saves the settings that lead to them."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

from httpx import Request, Response
from src.identity.crypto import encrypt_token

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


def refusal(status: int, message: str = "provider detail", **more: Any) -> Response:
    return Response(status, json={"error": {"message": message, **more}})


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


Execute = Callable[..., list[tuple[Any, ...]]]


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
