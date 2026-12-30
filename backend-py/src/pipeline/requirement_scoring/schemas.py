from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import Field

from src.schemas import CamelModel, UtcDatetime


class PartScore(CamelModel):
    score: int
    max: int
    notes: str


class ScoreBreakdown(CamelModel):
    title: PartScore
    business_value: PartScore
    acceptance_criteria: PartScore
    clarity_constraints: PartScore


class RequirementEvaluation(CamelModel):
    total_score: int
    total_pct: int
    breakdown: ScoreBreakdown
    improvements: list[str]
    revised_story_proposal: str = ""
    auto_generate_triggered: bool = False
    rules_score: int | None = None
    llm_adjustment: int | None = None
    confidence: float | None = None
    improvement_strategy: Literal["QUICK_FIX", "MAJOR_REVISION", "READY"] | None = None
    llm_analysis: str | None = None
    langfuse_trace_id: str | None = None
    hitl_required: bool | None = None
    hitl_reason: str | None = None


class ScoreResponse(CamelModel):
    ticket_id: UUID
    requirement_score: int
    requirement_score_pct: int
    requirement_score_label: str
    requirement_scored_at: UtcDatetime | None
    requirement_evaluation: RequirementEvaluation


class SimulateScoreRequest(CamelModel):
    description_override: str


class BatchScoreRequest(CamelModel):
    ticket_ids: list[UUID] = Field(min_length=1)


class BatchScoreResponse(CamelModel):
    accepted: bool
    count: int
