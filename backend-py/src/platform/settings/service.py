from __future__ import annotations

import time
from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.identity.crypto import decrypt_token, encrypt_token
from src.platform.settings.models import AppConfig
from src.platform.settings.schemas import BudgetUsageResponse, ConnectionTestResponse
from src.platform.token_usage.models import TokenUsage

LLM_CONFIG_KEY = "llm_config"
BUDGET_CONFIG_KEY = "budget_config"
FEATURE_FLAGS_KEY = "feature_flags"
JIRA_CONFIG_KEY = "jira_workspace_config"

DEFAULT_LLM_CONFIG: dict[str, Any] = {
    "primary": {
        "provider": "openai",
        "model": "gpt-4o-mini",
        "simpleModel": "gpt-4o-mini",
        "largeModel": "gpt-4o",
        "apiKey": "",
    },
    "fallback": {
        "provider": "groq",
        "model": "llama-3.3-70b-versatile",
        "simpleModel": "llama-3.1-8b-instant",
        "largeModel": "llama-3.3-70b-versatile",
        "apiKey": "",
    },
    "maxConcurrency": 5,
    "retryBackoffBaseMs": 1000,
    "cacheEnabled": False,
    "cacheTtlMs": 86400000,
    "primaryProvider": "openai",
    "primaryModel": "gpt-4o-mini",
    "fallbackProvider": "groq",
    "fallbackModel": "llama-3.3-70b-versatile",
    "apiKeys": {},
    "workflows": {},
}

DEFAULT_BUDGET_CONFIG: dict[str, Any] = {
    "monthlyBudgetEuro": 25.0,
    "alertThresholds": [50, 80, 95],
    "exhaustionBehavior": "fallback_to_groq",
}

DEFAULT_FEATURE_FLAGS: dict[str, Any] = {
    "enableEvaluation": False,
    "enableChatbot": True,
    "enableHitlWorkflow": True,
    "enableLangfuseTracing": True,
    "enableJiraPolling": False,
}

DEFAULT_JIRA_CONFIG: dict[str, Any] = {
    "baseUrl": settings.jira_base_url,
    "email": "",
    "apiTokenEncrypted": None,
    "enabled": False,
}


def _mask_secret(value: str | None) -> str | None:
    if not value:
        return None
    if len(value) <= 8:
        return "****"
    return f"{value[:4]}...{value[-4:]}"


async def _get_config(db: AsyncSession, key: str, default: dict[str, Any]) -> dict[str, Any]:
    row = await db.get(AppConfig, key)
    if row is None or not isinstance(row.value, dict):
        return dict(default)
    return {**default, **row.value}


async def _upsert_config(
    db: AsyncSession, key: str, value: dict[str, Any], updated_by: str, description: str
) -> dict[str, Any]:
    row = await db.get(AppConfig, key)
    if row is None:
        row = AppConfig(key=key, value=value, description=description, updated_by=updated_by)
        db.add(row)
    else:
        row.value = value
        row.updated_by = updated_by
    await db.commit()
    await db.refresh(row)
    return dict(row.value)


def _sanitize_llm_config(cfg: dict[str, Any]) -> dict[str, Any]:
    out = dict(cfg)
    raw_keys = cfg.get("apiKeys") or {}
    if isinstance(raw_keys, dict):
        out["apiKeys"] = {
            provider: _mask_secret(_safe_decrypt(val)) if val else None
            for provider, val in raw_keys.items()
        }
    for slot, default_slot in (("primary", DEFAULT_LLM_CONFIG["primary"]), ("fallback", DEFAULT_LLM_CONFIG["fallback"])):
        slot_cfg = dict(default_slot)
        if isinstance(cfg.get(slot), dict):
            slot_cfg.update(cfg[slot])
        if slot_cfg.get("apiKey"):
            slot_cfg["apiKey"] = _mask_secret(_safe_decrypt(str(slot_cfg["apiKey"]))) or ""
        out[slot] = slot_cfg
    return out


def _safe_decrypt(val: str) -> str:
    try:
        if val.count(":") == 2:
            return decrypt_token(val)
    except Exception:
        pass
    return val


async def get_llm_settings(db: AsyncSession) -> dict[str, Any]:
    cfg = await _get_config(db, LLM_CONFIG_KEY, DEFAULT_LLM_CONFIG)
    return _sanitize_llm_config(cfg)


async def update_llm_settings(
    db: AsyncSession, patch: dict[str, Any], user_id: str
) -> dict[str, Any]:
    current = await _get_config(db, LLM_CONFIG_KEY, DEFAULT_LLM_CONFIG)
    merged = {**current, **{k: v for k, v in patch.items() if k != "apiKeys"}}
    if "apiKeys" in patch and isinstance(patch["apiKeys"], dict):
        keys = dict(current.get("apiKeys") or {})
        for provider, val in patch["apiKeys"].items():
            if val is None or val == "":
                keys.pop(provider, None)
            elif isinstance(val, str) and "..." not in val:
                keys[provider] = encrypt_token(val)
        merged["apiKeys"] = keys
    saved = await _upsert_config(
        db, LLM_CONFIG_KEY, merged, user_id, "Global LLM orchestration settings"
    )
    return _sanitize_llm_config(saved)


async def reset_llm_settings(db: AsyncSession, user_id: str) -> dict[str, Any]:
    saved = await _upsert_config(
        db,
        LLM_CONFIG_KEY,
        dict(DEFAULT_LLM_CONFIG),
        user_id,
        "Global LLM orchestration settings",
    )
    return _sanitize_llm_config(saved)


async def get_provider_statuses(db: AsyncSession) -> list[dict[str, Any]]:
    cfg = await _get_config(db, LLM_CONFIG_KEY, DEFAULT_LLM_CONFIG)
    keys = cfg.get("apiKeys") or {}
    providers = ["openai", "groq", "gemini", "anthropic"]
    return [
        {
            "provider": p,
            "configured": bool(keys.get(p)),
            "hasKey": bool(keys.get(p)),
            "status": "configured" if keys.get(p) else "not_configured",
        }
        for p in providers
    ]


async def test_llm_connection(provider: str, api_key: str) -> ConnectionTestResponse:
    p = provider.lower().strip()
    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if p == "openai":
                resp = await client.get(
                    "https://api.openai.com/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
            elif p == "groq":
                resp = await client.get(
                    "https://api.groq.com/openai/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
            else:
                return ConnectionTestResponse(
                    success=bool(api_key.strip()),
                    provider=p,
                    message=f"Format validated for provider '{p}' (live probe supported for openai, groq).",
                    latencyMs=int((time.monotonic() - start) * 1000),
                )
        latency = int((time.monotonic() - start) * 1000)
        if resp.status_code == 200:
            return ConnectionTestResponse(
                success=True, provider=p, message="Connection successful", latencyMs=latency
            )
        return ConnectionTestResponse(
            success=False,
            provider=p,
            message=f"Provider returned HTTP {resp.status_code}",
            latencyMs=latency,
        )
    except Exception as exc:
        return ConnectionTestResponse(
            success=False,
            provider=p,
            message=str(exc),
            latencyMs=int((time.monotonic() - start) * 1000),
        )


async def test_workflow_connectivity(
    db: AsyncSession, workflow: str
) -> ConnectionTestResponse:
    cfg = await _get_config(db, LLM_CONFIG_KEY, DEFAULT_LLM_CONFIG)
    wf_cfg = (cfg.get("workflows") or {}).get(workflow) or {}
    provider = wf_cfg.get("provider") or cfg.get("primaryProvider", "openai")
    enc_key = (cfg.get("apiKeys") or {}).get(provider)
    if not enc_key:
        return ConnectionTestResponse(
            success=False,
            provider=provider,
            message=f"No API key configured for provider '{provider}' (workflow: {workflow})",
        )
    return await test_llm_connection(provider, _safe_decrypt(enc_key))


async def get_budget_settings(db: AsyncSession) -> dict[str, Any]:
    return await _get_config(db, BUDGET_CONFIG_KEY, DEFAULT_BUDGET_CONFIG)


async def update_budget_settings(
    db: AsyncSession, patch: dict[str, Any], user_id: str
) -> dict[str, Any]:
    current = await _get_config(db, BUDGET_CONFIG_KEY, DEFAULT_BUDGET_CONFIG)
    merged = {**current, **{k: v for k, v in patch.items() if v is not None}}
    return await _upsert_config(db, BUDGET_CONFIG_KEY, merged, user_id, "Monthly budget settings")


async def get_budget_usage(db: AsyncSession) -> BudgetUsageResponse:
    budget_cfg = await get_budget_settings(db)
    monthly_budget = float(budget_cfg.get("monthlyBudgetEuro", 25.0))
    thresholds = list(budget_cfg.get("alertThresholds", [50, 80, 95]))

    now = datetime.now(UTC)
    month_start = datetime(now.year, now.month, 1)

    total_spend_val = (
        await db.execute(
            select(func.coalesce(func.sum(TokenUsage.cost_euro), 0)).where(
                TokenUsage.created_at >= month_start
            )
        )
    ).scalar_one()
    call_count = int(
        (
            await db.execute(
                select(func.count(TokenUsage.id)).where(TokenUsage.created_at >= month_start)
            )
        ).scalar_one()
        or 0
    )

    by_action_rows = (
        await db.execute(
            select(TokenUsage.action_type, func.coalesce(func.sum(TokenUsage.cost_euro), 0))
            .where(TokenUsage.created_at >= month_start)
            .group_by(TokenUsage.action_type)
        )
    ).all()
    by_provider_rows = (
        await db.execute(
            select(TokenUsage.provider, func.coalesce(func.sum(TokenUsage.cost_euro), 0))
            .where(TokenUsage.created_at >= month_start)
            .group_by(TokenUsage.provider)
        )
    ).all()

    spend = float(total_spend_val or 0)
    remaining = max(monthly_budget - spend, 0.0)
    pct = round((spend / monthly_budget) * 100, 2) if monthly_budget > 0 else 0.0
    by_action_dict = {
        (k.value if hasattr(k, "value") else str(k)): float(v) for k, v in by_action_rows
    }
    breakdown = {
        action: {
            "cost": cost,
            "percent": round((cost / spend) * 100, 1) if spend > 0 else 0.0,
        }
        for action, cost in by_action_dict.items()
    }

    return BudgetUsageResponse(
        period=now.strftime("%Y-%m"),
        totalCost=round(spend, 6),
        limit=monthly_budget,
        percentage=pct,
        breakdown=breakdown,
        monthlyBudgetEuro=monthly_budget,
        currentSpendEuro=round(spend, 6),
        remainingEuro=round(remaining, 6),
        percentageUsed=pct,
        alertThresholds=thresholds,
        byActionType=by_action_dict,
        byProvider={
            (k.value if hasattr(k, "value") else str(k)): float(v) for k, v in by_provider_rows
        },
        callCount=call_count,
    )


async def get_feature_flags(db: AsyncSession) -> dict[str, Any]:
    return await _get_config(db, FEATURE_FLAGS_KEY, DEFAULT_FEATURE_FLAGS)


async def update_feature_flags(
    db: AsyncSession, patch: dict[str, Any], user_id: str
) -> dict[str, Any]:
    current = await _get_config(db, FEATURE_FLAGS_KEY, DEFAULT_FEATURE_FLAGS)
    merged = {**current, **patch}
    return await _upsert_config(db, FEATURE_FLAGS_KEY, merged, user_id, "Feature flags overrides")


async def reset_feature_flags(db: AsyncSession, user_id: str) -> dict[str, Any]:
    return await _upsert_config(
        db, FEATURE_FLAGS_KEY, dict(DEFAULT_FEATURE_FLAGS), user_id, "Feature flags overrides"
    )


async def get_jira_workspace_config(db: AsyncSession) -> dict[str, Any]:
    cfg = await _get_config(db, JIRA_CONFIG_KEY, DEFAULT_JIRA_CONFIG)
    return {
        "baseUrl": cfg.get("baseUrl", ""),
        "email": cfg.get("email", ""),
        "hasApiToken": bool(cfg.get("apiTokenEncrypted")),
        "enabled": bool(cfg.get("enabled", False)),
    }


async def update_jira_workspace_config(
    db: AsyncSession, patch: dict[str, Any], user_id: str
) -> dict[str, Any]:
    current = await _get_config(db, JIRA_CONFIG_KEY, DEFAULT_JIRA_CONFIG)
    merged = dict(current)
    if "baseUrl" in patch and patch["baseUrl"] is not None:
        merged["baseUrl"] = str(patch["baseUrl"]).strip()
    if "email" in patch and patch["email"] is not None:
        merged["email"] = str(patch["email"]).strip()
    if "enabled" in patch and patch["enabled"] is not None:
        merged["enabled"] = bool(patch["enabled"])
    if "apiToken" in patch and patch["apiToken"] is not None:
        token_val = str(patch["apiToken"]).strip()
        merged["apiTokenEncrypted"] = encrypt_token(token_val) if token_val else None

    await _upsert_config(db, JIRA_CONFIG_KEY, merged, user_id, "Jira workspace configuration")
    return {
        "baseUrl": merged.get("baseUrl", ""),
        "email": merged.get("email", ""),
        "hasApiToken": bool(merged.get("apiTokenEncrypted")),
        "enabled": bool(merged.get("enabled", False)),
    }


async def test_jira_connection(payload: dict[str, Any]) -> ConnectionTestResponse:
    base_url = str(payload.get("baseUrl", "")).rstrip("/")
    email = str(payload.get("email", "")).strip()
    api_token = str(payload.get("apiToken", "")).strip()
    if not base_url or not email or not api_token:
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message="baseUrl, email, and apiToken are required",
        )
    start = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{base_url}/rest/api/3/myself",
                auth=(email, api_token),
            )
        latency = int((time.monotonic() - start) * 1000)
        if resp.status_code == 200:
            return ConnectionTestResponse(
                success=True, provider="jira", message="Jira connection successful", latencyMs=latency
            )
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message=f"Jira returned HTTP {resp.status_code}",
            latencyMs=latency,
        )
    except Exception as exc:
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message=str(exc),
            latencyMs=int((time.monotonic() - start) * 1000),
        )
