from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from src.pipeline.requirement_scoring.configurable import ScoringRule


class UpsertProjectConfigRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    templateId: UUID
    ruleOverrides: dict[str, Any] | list[Any] | None = None
    promptOverrideTags: dict[str, Any] | list[Any] | None = None
    customPrompt: str | None = None
    thresholdBlocker: int = 3
    thresholdRefinement: int = 7
    ruleEngineWeight: float = 0.5
    llmAdjustmentWeight: float = 0.5
    strategyMapping: dict[str, Any] | None = None
    llmModel: str | None = None
    llmMaxTokens: int = 1500
    llmConfidenceThreshold: int = 70
    isActive: bool = True
    changeSummary: str | None = None


class RollbackConfigRequest(BaseModel):
    versionId: UUID


class DryRunRequest(BaseModel):
    rules: list[ScoringRule] = Field(max_length=100)
    limit: int = Field(default=10, ge=1, le=50)


class ProjectConfigResponse(BaseModel):
    id: UUID
    projectId: UUID
    templateId: UUID
    ruleOverrides: Any | None = None
    promptOverrideTags: Any | None = None
    customPrompt: str | None = None
    thresholdBlocker: int
    thresholdRefinement: int
    ruleEngineWeight: float
    llmAdjustmentWeight: float
    strategyMapping: dict[str, Any]
    llmModel: str | None = None
    llmMaxTokens: int
    llmConfidenceThreshold: int
    isActive: bool
    createdBy: UUID
    createdAt: datetime
    updatedAt: datetime


class ConfigVersionResponse(BaseModel):
    id: UUID
    configId: UUID
    # 1 is the oldest
    versionNumber: int
    configSnapshot: dict[str, Any]
    changedBy: UUID
    changeSummary: str | None = None
    isCurrent: bool
    canRollback: bool
    createdAt: datetime
