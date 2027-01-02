"""One request to one provider. All of them offer the OpenAI API."""

from __future__ import annotations

import asyncio
import re
import time
from collections.abc import Sequence
from dataclasses import dataclass, replace
from typing import Any

import httpx
import openai
from openai.types.chat import ChatCompletion, ChatCompletionMessageParam

from src.platform.llm.catalog import PROVIDERS

Messages = Sequence[ChatCompletionMessageParam]

API_KEY = re.compile(r"\b(sk-|gsk_|AIza)")
MAX_EXPLANATION = 300


@dataclass(frozen=True)
class Route:
    """Where a call goes."""

    provider: str
    model: str
    api_key: str

    @property
    def label(self) -> str:
        return PROVIDERS[self.provider].label


@dataclass(frozen=True)
class Limits:
    temperature: float
    max_tokens: int
    timeout_seconds: float


@dataclass(frozen=True)
class Reply:
    content: str = ""
    input_tokens: int = 0
    output_tokens: int = 0
    cached_tokens: int = 0
    cache_write_input_tokens: int = 0
    input_audio_tokens: int = 0
    output_audio_tokens: int = 0
    latency_ms: int = 0


class ProviderError(Exception):
    def __init__(
        self,
        reason: str,
        *,
        retry: bool = False,
        rate_limited: bool = False,
        timed_out: bool = False,
        reply: Reply | None = None,
    ) -> None:
        super().__init__(reason)
        self.reason = reason
        self.retry = retry
        self.rate_limited = rate_limited
        self.timed_out = timed_out
        # What was paid for, although it is of no use
        self.reply = reply or Reply()


def _explanation(error: openai.APIStatusError, route: Route, messages: Messages) -> str:
    """What the provider says is wrong, or nothing if that could repeat a key or the prompt."""
    body = error.body if isinstance(error.body, dict) else {}
    message = body.get("message")
    if not isinstance(message, str) or str(body.get("param") or "").startswith("messages"):
        return ""
    words = message.split()
    text = " ".join(words)
    if route.api_key in text or API_KEY.search(text):
        return ""
    prompt = " ".join(" ".join(str(m.get("content", "")).split()) for m in messages).lower()
    quotes = (" ".join(words[i : i + 4]).lower() for i in range(len(words) - 3))
    if any(quote in prompt for quote in quotes):
        return ""
    return text if len(text) <= MAX_EXPLANATION else f"{text[:MAX_EXPLANATION]}…"


def _status_error(
    route: Route, error: openai.APIStatusError, messages: Messages
) -> ProviderError:
    status = error.status_code
    if status in (401, 403):
        return ProviderError(f"{route.label} refused the API key")
    if status == 404:
        return ProviderError(f"{route.label} does not offer the model {route.model}")
    if status == 429 and "insufficient_quota" in (error.code, error.type):
        # A real limit passes. This one needs a payment.
        return ProviderError(f"{route.label} says that there is no credit left")
    if status == 429:
        return ProviderError(f"{route.label} is limiting requests", retry=True, rate_limited=True)
    if status >= 500:
        return ProviderError(f"{route.label} answered with HTTP {status}", retry=True)
    reason = f"{route.label} refused the request (HTTP {status})"
    if text := _explanation(error, route, messages):
        reason = f"{reason}: {text}"
    return ProviderError(reason)


def _extra_int(obj: Any, *keys: str) -> int:
    if obj is None:
        return 0
    extra = getattr(obj, "model_extra", None)
    for key in keys:
        value = getattr(obj, key, None)
        if value is None and isinstance(extra, dict):
            value = extra.get(key)
        if value is not None:
            return int(value)
    return 0


def _reply(completion: ChatCompletion) -> Reply:
    usage = completion.usage
    if usage is None:
        return Reply(completion.choices[0].message.content or "")
    prompt_details = usage.prompt_tokens_details
    completion_details = usage.completion_tokens_details
    return Reply(
        content=completion.choices[0].message.content or "",
        input_tokens=usage.prompt_tokens,
        # Some providers count hidden thinking only in the total
        output_tokens=max(usage.completion_tokens, usage.total_tokens - usage.prompt_tokens),
        cached_tokens=(prompt_details.cached_tokens or 0) if prompt_details else 0,
        cache_write_input_tokens=(
            _extra_int(
                prompt_details, "cache_creation_input_tokens", "cache_write_input_tokens"
            )
            or _extra_int(usage, "cache_creation_input_tokens", "cache_write_input_tokens")
        ),
        input_audio_tokens=(prompt_details.audio_tokens or 0) if prompt_details else 0,
        output_audio_tokens=(completion_details.audio_tokens or 0) if completion_details else 0,
    )


async def ask(
    http: httpx.AsyncClient, route: Route, messages: Messages, limits: Limits, *, json_mode: bool
) -> Reply:
    provider = PROVIDERS[route.provider]
    model = provider.model(route.model)
    request: dict[str, Any] = {
        provider.max_tokens_field: limits.max_tokens + model.thinking_tokens,
    }
    if provider.accepts_temperature:
        request["temperature"] = limits.temperature
    if model.reasoning_effort:
        request["reasoning_effort"] = model.reasoning_effort
    if json_mode:
        request["response_format"] = {"type": "json_object"}

    client = openai.AsyncOpenAI(
        api_key=route.api_key, base_url=provider.base_url, http_client=http, max_retries=0
    )
    started = time.monotonic()
    try:
        async with asyncio.timeout(limits.timeout_seconds):
            completion = await client.chat.completions.create(
                model=route.model,
                messages=messages,
                timeout=limits.timeout_seconds,
                **request,
            )
    except (TimeoutError, openai.APITimeoutError) as error:
        raise ProviderError(
            f"{route.label} did not answer in time", retry=True, timed_out=True
        ) from error
    except openai.APIStatusError as error:
        raise _status_error(route, error, messages) from error
    except openai.APIError as error:
        raise ProviderError(f"{route.label} could not be reached", retry=True) from error

    if not completion.choices:
        raise ProviderError(f"{route.label} sent an empty answer", retry=True)
    reply = replace(_reply(completion), latency_ms=round((time.monotonic() - started) * 1000))
    if completion.choices[0].finish_reason == "length":
        raise ProviderError(
            f"The answer of {route.label} was cut off at {limits.max_tokens} tokens", reply=reply
        )
    if not reply.content.strip():
        raise ProviderError(f"{route.label} sent an empty answer", retry=True, reply=reply)
    return reply
