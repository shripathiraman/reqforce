from __future__ import annotations

from typing import Literal
from uuid import UUID

from pydantic import Field

from src.platform.llm.agent import Provenance
from src.schemas import CamelModel, UtcDatetime

Strategy = Literal["QUICK_FIX", "MAJOR_REVISION", "READY"]


class RevisedStory(CamelModel):
    title: str = ""
    business_value: str = ""
    acceptance_criteria: list[str] = []
    constraints: list[str] = []


class ScoreReview(CamelModel):
    """What the model must return."""

    adjustment: float = Field(description="-1, 0 or +1, added to the score of the rules")
    confidence: float = Field(ge=0, le=100, description="0 to 100: certainty of the final score")
    reasoning: str = Field(description="Why the score is adjusted or not")
    improvements: list[str] = Field(description="The most useful improvements, at most 3")
    improvement_strategy: Strategy = Field(
        description="QUICK_FIX for 1 or 2 improvements, MAJOR_REVISION for 3 or more, READY for 8 or 9"
    )
    revised_story: RevisedStory | None = Field(default=None, description="A better version")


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
    improvement_strategy: Strategy | None = None
    llm_analysis: str | None = None
    langfuse_trace_id: str | None = None
    hitl_required: bool | None = None
    hitl_reason: str | None = None
    provenance: Provenance | None = None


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
    ticket_ids: list[UUID] = Field(min_length=1, max_length=100)


class BatchScoreResponse(CamelModel):
    accepted: bool
    count: int


class DryRunResult(CamelModel):
    """Both scores are those of the rules alone."""

    ticket_key: str
    summary: str
    current_score: int
    proposed_score: int
    delta: int
    fired_rules: list[str]
