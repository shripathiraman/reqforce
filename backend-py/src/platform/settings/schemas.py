from __future__ import annotations

from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

from src.schemas import CamelModel, UtcDatetime


class ConnectionTestResponse(BaseModel):
    success: bool
    provider: str | None = None
    message: str
    latencyMs: int | None = None


class BudgetAllocation(CamelModel):
    """How the budget is split, in percent."""

    generation: int = Field(default=40, ge=0)
    chatbot: int = Field(default=40, ge=0)
    parsing: int = Field(default=20, ge=0)

    @model_validator(mode="after")
    def _adds_up(self) -> Self:
        total = self.generation + self.chatbot + self.parsing
        if total != 100:
            raise ValueError(f"The allocation must add up to 100%, got {total}%")
        return self


class BudgetSettings(CamelModel):
    monthly_budget_eur: float = Field(default=25.0, ge=0)
    alert_threshold_percent: int = Field(default=80, ge=0, le=100)
    allocation: BudgetAllocation = BudgetAllocation()
    exhaustion_behavior: Literal["fallback_to_groq", "hard_stop"] = "fallback_to_groq"


class ActionCost(CamelModel):
    cost: float
    percent: float


class BudgetUsageResponse(CamelModel):
    total_cost: float
    limit: float
    percentage: float
    currency: Literal["EUR"] = "EUR"
    period: str
    breakdown: dict[str, ActionCost]


class FeatureFlag(CamelModel):
    key: str
    name: str
    description: str
    enabled: bool
    # Percentage of users
    rollout: float | None = Field(default=None, ge=0, le=100)
    category: Literal["core", "optimization", "experimental", "beta"]


class UpdateFeatureFlagsRequest(CamelModel):
    flags: dict[str, FeatureFlag]


class FeatureFlagsResponse(CamelModel):
    """Only the flags that an admin has changed. The web app has the defaults."""

    flags: dict[str, FeatureFlag]
    last_updated: UtcDatetime


class JiraWorkspaceConfigRequest(CamelModel):
    jira_base_url: str | None = None
    service_account_email: str | None = None
    service_account_token: str | None = None
    enabled: bool | None = None


class JiraWorkspaceConfigResponse(CamelModel):
    jira_base_url: str
    service_account_email: str
    # Masked
    service_account_token: str
    is_configured: bool
    enabled: bool
