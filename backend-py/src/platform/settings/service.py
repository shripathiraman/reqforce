"""Budget, feature flags and the Jira connection. The LLM settings are in `llm.py`."""

from __future__ import annotations

import time
from datetime import UTC, datetime
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.identity.crypto import encrypt_token
from src.platform.settings.models import AppConfig
from src.platform.settings.schemas import (
    ActionCost,
    BudgetSettings,
    BudgetUsageResponse,
    ConnectionTestResponse,
    FeatureFlagsResponse,
    JiraWorkspaceConfigRequest,
    JiraWorkspaceConfigResponse,
    UpdateFeatureFlagsRequest,
)
from src.platform.settings.store import is_mask, load_value, reveal, save_value
from src.platform.token_usage.models import TokenUsage, TokenUsageActionType

BUDGET_KEY = "budget_config"
NESTJS_BUDGET_KEY = "budget_settings"
FLAGS_KEY = "feature_flags"
NESTJS_FLAGS_KEY = "feature_flags_settings"
JIRA_KEY = "jira_workspace_config"


# ── Budget ───────────────────────────────────────────────────────────
async def get_budget_settings(db: AsyncSession) -> dict[str, Any]:
    """What NestJS saved counts until the first save here."""
    saved = await load_value(db, BUDGET_KEY)
    if saved is None:
        saved = await load_value(db, NESTJS_BUDGET_KEY) or {}
    if "monthlyBudgetEur" not in saved and "monthlyBudgetEuro" in saved:
        saved["monthlyBudgetEur"] = saved["monthlyBudgetEuro"]
    return BudgetSettings.model_validate(saved).model_dump(by_alias=True)


async def update_budget_settings(
    db: AsyncSession, changes: BudgetSettings, user_id: str
) -> dict[str, Any]:
    current = await get_budget_settings(db)
    merged = {**current, **changes.model_dump(by_alias=True, exclude_unset=True)}
    await save_value(db, BUDGET_KEY, merged, user_id, "Monthly budget settings")
    await db.commit()
    return merged


async def get_budget_usage(db: AsyncSession) -> BudgetUsageResponse:
    """The costs of this calendar month, in UTC."""
    limit = float((await get_budget_settings(db))["monthlyBudgetEur"])
    now = datetime.now(UTC)
    rows = await db.execute(
        select(TokenUsage.action_type, func.sum(TokenUsage.cost_euro))
        .where(TokenUsage.created_at >= datetime(now.year, now.month, 1))
        .group_by(TokenUsage.action_type)
    )
    costs = {action: float(cost) for action, cost in rows.tuples()}
    total = round(sum(costs.values()), 6)

    def percent_of(part: float, whole: float) -> float:
        return round(part / whole * 100, 2) if whole > 0 else 0

    return BudgetUsageResponse(
        total_cost=total,
        limit=limit,
        percentage=percent_of(total, limit),
        period=now.strftime("%Y-%m"),
        breakdown={
            action.value: ActionCost(
                cost=costs.get(action, 0), percent=percent_of(costs.get(action, 0), total)
            )
            for action in TokenUsageActionType
        },
    )


# ── Feature flags ────────────────────────────────────────────────────
async def get_feature_flags(db: AsyncSession) -> FeatureFlagsResponse:
    for key in (FLAGS_KEY, NESTJS_FLAGS_KEY):
        row = await db.get(AppConfig, key)
        if row is not None and "flags" in row.value:
            return FeatureFlagsResponse(flags=row.value["flags"], last_updated=row.updated_at)
    return FeatureFlagsResponse(flags={}, last_updated=datetime.now(UTC))


async def update_feature_flags(
    db: AsyncSession, changes: UpdateFeatureFlagsRequest, user_id: str
) -> FeatureFlagsResponse:
    value = changes.model_dump(by_alias=True, exclude_none=True)
    row = await save_value(db, FLAGS_KEY, value, user_id, "Feature flags that differ from the app")
    await db.commit()
    await db.refresh(row)
    return FeatureFlagsResponse(flags=changes.flags, last_updated=row.updated_at)


async def reset_feature_flags(db: AsyncSession, user_id: str) -> FeatureFlagsResponse:
    # An empty row, so that the flags NestJS saved do not come back
    return await update_feature_flags(db, UpdateFeatureFlagsRequest(flags={}), user_id)


# ── Jira connection ──────────────────────────────────────────────────
async def _load_jira(db: AsyncSession) -> dict[str, Any]:
    """In the NestJS format. An earlier version of this API used other names in the same row."""
    saved = await load_value(db, JIRA_KEY) or {}
    return {
        "jiraBaseUrl": saved.get("baseUrl") or saved.get("jiraBaseUrl") or settings.jira_base_url,
        "serviceAccountEmail": saved.get("email") or saved.get("serviceAccountEmail") or "",
        "serviceAccountToken": saved.get("apiTokenEncrypted")
        or saved.get("serviceAccountToken")
        or "",
        "enabled": bool(saved.get("enabled")),
    }


def _jira_response(config: dict[str, Any]) -> JiraWorkspaceConfigResponse:
    token = config["serviceAccountToken"]
    return JiraWorkspaceConfigResponse(
        jira_base_url=config["jiraBaseUrl"],
        service_account_email=config["serviceAccountEmail"],
        service_account_token="********" if token else "",
        is_configured=bool(config["jiraBaseUrl"] and config["serviceAccountEmail"] and token),
        enabled=config["enabled"],
    )


async def get_jira_workspace_config(db: AsyncSession) -> JiraWorkspaceConfigResponse:
    return _jira_response(await _load_jira(db))


async def get_jira_workspace_credentials(db: AsyncSession) -> dict[str, str] | None:
    """Return decrypted workspace Jira credentials, or None if incomplete."""
    config = await _load_jira(db)
    credentials = {
        "jiraBaseUrl": config["jiraBaseUrl"].rstrip("/"),
        "email": config["serviceAccountEmail"],
        "token": reveal(config["serviceAccountToken"]),
    }
    return credentials if all(credentials.values()) else None


async def update_jira_workspace_config(
    db: AsyncSession, changes: JiraWorkspaceConfigRequest, user_id: str
) -> JiraWorkspaceConfigResponse:
    config = await _load_jira(db)
    if changes.jira_base_url is not None:
        config["jiraBaseUrl"] = changes.jira_base_url.strip().rstrip("/")
    if changes.service_account_email is not None:
        config["serviceAccountEmail"] = changes.service_account_email.strip()
    if changes.enabled is not None:
        config["enabled"] = changes.enabled
    token = changes.service_account_token
    if token is not None and not is_mask(token):
        config["serviceAccountToken"] = encrypt_token(token.strip()) if token.strip() else ""

    await save_value(db, JIRA_KEY, config, user_id, "Jira workspace configuration")
    await db.commit()
    return _jira_response(config)


async def test_jira_connection(
    db: AsyncSession, form: JiraWorkspaceConfigRequest
) -> ConnectionTestResponse:
    """Tests the form. What it leaves out, or shows masked, comes from the saved settings."""
    saved = await _load_jira(db)
    base_url = (form.jira_base_url or saved["jiraBaseUrl"]).strip().rstrip("/")
    email = (form.service_account_email or saved["serviceAccountEmail"]).strip()
    api_token = (form.service_account_token or "").strip()
    if not api_token or is_mask(api_token):
        api_token = reveal(saved["serviceAccountToken"])

    if not base_url or not email or not api_token:
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message="Jira Base URL, Service Account Email, and API Token are required",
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
                success=True,
                provider="jira",
                message="Jira connection successful",
                latencyMs=latency,
            )
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message=f"Jira returned HTTP {resp.status_code}",
            latencyMs=latency,
        )
    except (httpx.HTTPError, httpx.InvalidURL) as error:
        return ConnectionTestResponse(
            success=False,
            provider="jira",
            message=str(error) or "Could not reach Jira",
            latencyMs=int((time.monotonic() - start) * 1000),
        )
