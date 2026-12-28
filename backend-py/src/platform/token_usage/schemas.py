from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class TokenUsageItem(BaseModel):
    id: UUID
    userId: UUID
    provider: str
    model: str
    actionType: str
    inputTokens: int
    outputTokens: int
    cachedInputTokens: int
    isCached: bool
    costEuro: float
    latencyMs: int
    status: str
    relatedEntityType: str | None = None
    relatedEntityId: UUID | None = None
    createdAt: datetime


class PaginatedTokenUsageResponse(BaseModel):
    data: list[TokenUsageItem]
    total: int
    page: int
    limit: int
    totalPages: int


class DailyCostPoint(BaseModel):
    date: str
    costEuro: float
    inputTokens: int
    outputTokens: int
    calls: int


class TokenUsageSummaryResponse(BaseModel):
    totalCostEuro: float
    totalInputTokens: int
    totalOutputTokens: int
    totalCalls: int
    byActionType: dict[str, float]
    byProvider: dict[str, float]
    dailyTrend: list[DailyCostPoint]
