"""LLM settings: providers, encrypted keys, and the tuning of each workflow."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any, Literal

import httpx
from pydantic.alias_generators import to_snake
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.crypto import encrypt_token
from src.platform.settings.llm_schemas import (
    LlmConnectionResult,
    LlmSettings,
    ProviderSettings,
    ProviderStatus,
    Workflow,
    WorkflowProviderResult,
    WorkflowTestResult,
)
from src.platform.settings.store import is_mask, load_value, mask, reveal, save_value

KEY = "llm_config"
NESTJS_KEY = "llm_settings"

Slot = Literal["primary", "fallback"]
SLOTS: tuple[Slot, Slot] = ("primary", "fallback")

PROVIDER_LABELS = {
    "openai": "OpenAI",
    "groq": "Groq",
    "gemini": "Google Gemini",
    "anthropic": "Anthropic",
}
# Listing the models needs a valid key and costs nothing
MODEL_LISTS = {
    "openai": "https://api.openai.com/v1/models",
    "groq": "https://api.groq.com/openai/v1/models",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/models",
    "anthropic": "https://api.anthropic.com/v1/models",
}


def _merge(settings: LlmSettings, changes: dict[str, Any]) -> LlmSettings:
    """`changes` may leave out settings, and parts of a provider or a workflow."""
    merged = settings.model_dump(by_alias=True)
    for name, value in changes.items():
        if isinstance(value, dict) and isinstance(merged.get(name), dict):
            merged[name] |= value
        else:
            merged[name] = value
    return LlmSettings.model_validate(merged)


async def _load(db: AsyncSession) -> LlmSettings:
    """With the keys as stored. What NestJS saved counts until the first save here."""
    nestjs = await load_value(db, NESTJS_KEY) or {}
    own = await load_value(db, KEY)
    settings = _merge(LlmSettings(), nestjs if own is None else own)
    for slot in SLOTS:
        provider: ProviderSettings = getattr(settings, slot)
        if is_mask(provider.api_key):
            earlier = nestjs.get(slot) or {}
            same_provider = earlier.get("provider") == provider.provider
            provider.api_key = str(earlier.get("apiKey") or "") if same_provider else ""
    return settings


async def _save(db: AsyncSession, settings: LlmSettings, user_id: str) -> None:
    for slot in SLOTS:
        provider: ProviderSettings = getattr(settings, slot)
        key = reveal(provider.api_key)
        provider.api_key = encrypt_token(key) if key else ""
    await save_value(db, KEY, settings.model_dump(by_alias=True), user_id, "LLM settings")

    # NestJS stored its keys in plain text. Do not leave them behind.
    nestjs = await load_value(db, NESTJS_KEY)
    if nestjs is not None:
        for slot in SLOTS:
            if isinstance(nestjs.get(slot), dict):
                nestjs[slot] = {**nestjs[slot], "apiKey": getattr(settings, slot).api_key}
        await save_value(db, NESTJS_KEY, nestjs, user_id, "LLM settings of the NestJS backend")
    await db.commit()


def _masked(settings: LlmSettings) -> LlmSettings:
    masked = settings.model_copy(deep=True)
    for slot in SLOTS:
        provider: ProviderSettings = getattr(masked, slot)
        provider.api_key = mask(reveal(provider.api_key))
    return masked


async def get_llm_settings(db: AsyncSession) -> LlmSettings:
    return _masked(await _load(db))


async def update_llm_settings(db: AsyncSession, changes: LlmSettings, user_id: str) -> LlmSettings:
    """A key that comes back masked was not edited, so the stored one stays."""
    current = await _load(db)
    settings = _merge(current, changes.model_dump(by_alias=True, exclude_unset=True))
    for slot in SLOTS:
        provider: ProviderSettings = getattr(settings, slot)
        stored: ProviderSettings = getattr(current, slot)
        if is_mask(provider.api_key):
            same_provider = stored.provider == provider.provider
            provider.api_key = stored.api_key if same_provider else ""
    await _save(db, settings, user_id)
    return _masked(settings)


async def reset_llm_settings(db: AsyncSession, user_id: str) -> LlmSettings:
    settings = LlmSettings().model_copy(deep=True)
    await _save(db, settings, user_id)
    return settings


async def get_provider_statuses(db: AsyncSession) -> list[ProviderStatus]:
    settings = await _load(db)
    connected = {
        provider.provider
        for provider in (settings.primary, settings.fallback)
        if reveal(provider.api_key)
    }
    return [
        ProviderStatus(provider=name, label=label, connected=name in connected)
        for name, label in PROVIDER_LABELS.items()
    ]


async def get_llm_http_client() -> AsyncGenerator[httpx.AsyncClient, None]:
    async with httpx.AsyncClient(timeout=10) as client:
        yield client


async def check_connection(
    client: httpx.AsyncClient, provider: str, api_key: str
) -> LlmConnectionResult:
    url = MODEL_LISTS.get(provider)
    if url is None:
        return LlmConnectionResult(
            success=False, message=f"A connection to '{provider}' cannot be tested"
        )
    label = PROVIDER_LABELS[provider]
    headers = (
        {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
        if provider == "anthropic"
        else {"Authorization": f"Bearer {api_key}"}
    )
    try:
        response = await client.get(url, headers=headers)
    except httpx.HTTPError:
        return LlmConnectionResult(success=False, message=f"Could not reach {label}")
    if response.is_success:
        return LlmConnectionResult(success=True, message=f"Connected to {label} successfully")
    reason = {
        401: "refused the API key",
        403: "refused the API key",
        429: "is limiting requests. Wait a minute and try again",
    }.get(response.status_code, f"answered with HTTP {response.status_code}")
    return LlmConnectionResult(success=False, message=f"{label} {reason}")


async def check_workflow(
    db: AsyncSession, client: httpx.AsyncClient, workflow: Workflow
) -> WorkflowTestResult:
    settings = await _load(db)
    tuning = getattr(settings, to_snake(workflow))

    async def check(slot: Slot, model: str | None) -> WorkflowProviderResult:
        provider: ProviderSettings = getattr(settings, slot)
        key = reveal(provider.api_key)
        result = (
            await check_connection(client, provider.provider, key)
            if key
            else LlmConnectionResult(
                success=False,
                message=f"No API key configured for {slot} provider ({provider.provider})",
            )
        )
        return WorkflowProviderResult(
            success=result.success,
            message=result.message,
            provider=provider.provider,
            model=model or provider.simple_model,
        )

    primary, fallback = await asyncio.gather(
        check("primary", tuning.primary_model), check("fallback", tuning.fallback_model)
    )
    return WorkflowTestResult(primary=primary, fallback=fallback)
