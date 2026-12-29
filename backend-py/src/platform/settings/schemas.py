from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class TestLlmConnectionRequest(BaseModel):
    provider: str = Field(min_length=1)
    apiKey: str = Field(min_length=1)


class TestWorkflowConnectivityRequest(BaseModel):
    workflow: str = Field(min_length=1)


class ConnectionTestResponse(BaseModel):
    success: bool
    provider: str | None = None
    message: str
    latencyMs: int | None = None


class UpdateBudgetSettingsRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    monthlyBudgetEuro: float | None = Field(default=None, ge=0)
    alertThresholds: list[int] | None = None
    exhaustionBehavior: str | None = None


class UpdateJiraWorkspaceConfigRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    baseUrl: str | None = None
    email: str | None = None
    apiToken: str | None = None
    enabled: bool | None = None
    # Frontend-compatible field aliases
    jiraBaseUrl: str | None = None
    serviceAccountEmail: str | None = None
    serviceAccountToken: str | None = None


class GenericSettingsPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


class BudgetUsageResponse(BaseModel):
    period: str
    totalCost: float
    limit: float
    percentage: float
    breakdown: dict[str, dict[str, Any]]
    monthlyBudgetEuro: float
    currentSpendEuro: float
    remainingEuro: float
    percentageUsed: float
    alertThresholds: list[int]
    byActionType: dict[str, float]
    byProvider: dict[str, float]
    callCount: int
