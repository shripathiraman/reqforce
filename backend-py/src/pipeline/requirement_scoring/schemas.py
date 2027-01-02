from __future__ import annotations

from typing import Any, Literal
from uuid import UUID

from pydantic import Field

from src.platform.llm.agent import Provenance
from src.schemas import CamelModel, UtcDatetime

MAX_SCORE = 9
Strategy = Literal["QUICK_FIX", "MAJOR_REVISION", "READY"]


class RevisedStory(CamelModel):
    title: str = Field(default="", description="As a ..., I want ..., so that ...")
    business_value: str = Field(default="", description="Why it matters, with a number if known")
    acceptance_criteria: list[str] = Field(
        default=[], description="Given ..., when ..., then ... One outcome each, at most 8"
    )
    constraints: list[str] = []


class ScoreReview(CamelModel):
    """What the model must return."""

    adjustment: float = Field(description="-2 to +1, added to the score of the rules")
    confidence: float = Field(ge=0, le=100, description="0 to 100: certainty of the adjustment")
    reasoning: str = Field(description="Why the score is adjusted or not, in 1 to 3 sentences")
    improvements: list[str] = Field(
        description="At most 3, the most useful first. Empty if nothing needs to change"
    )
    revised_story: RevisedStory | None = Field(
        default=None, description="The better version. null only if there are no improvements"
    )


class PartScore(CamelModel):
    score: int
    max: int
    notes: str


class ScoreBreakdown(CamelModel):
    title: PartScore
    business_value: PartScore
    acceptance_criteria: PartScore
    clarity_constraints: PartScore


class CheckResult(CamelModel):
    name: str
    met: bool
    must_have: bool
    # What a missed check looks for, such as '"audit" in the acceptance criteria'
    needs: str | None = None


class RequirementEvaluation(CamelModel):
    total_score: int
    total_pct: int
    breakdown: ScoreBreakdown
    improvements: list[str]
    revised_story_proposal: str = ""
    auto_generate_triggered: bool = False
    rules_score: int | None = None
    # None for a score from before the checks of 2026-12-31
    checks: list[CheckResult] | None = None
    # The name of the rule set, or of the company standard
    rule_set: str | None = None
    llm_adjustment: int | None = None
    confidence: float | None = None
    improvement_strategy: Strategy | None = None
    llm_analysis: str | None = None
    langfuse_trace_id: str | None = None
    # Not stored: it follows the settings of today
    langfuse_trace_url: str | None = None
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
    # What changed since the ticket was scored. Filled in when a saved score is read.
    outdated_because: list[Literal["rules", "ticket"]] = []


class ScoreRecord(CamelModel):
    """A score from the history of a ticket."""

    requirement_score: int
    requirement_scored_at: UtcDatetime
    requirement_evaluation: RequirementEvaluation
    # The checks, the text about the projects and what the ticket said
    scored_with: dict[str, Any]


class SimulateScoreRequest(CamelModel):
    description_override: str


class BatchScoreRequest(CamelModel):
    ticket_ids: list[UUID] = Field(min_length=1, max_length=100)


class BatchScoreResponse(CamelModel):
    accepted: bool
    count: int
