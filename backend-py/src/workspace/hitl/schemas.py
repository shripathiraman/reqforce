from __future__ import annotations

from typing import Annotated, Any, Self
from uuid import UUID

from pydantic import StringConstraints, model_validator

from src.schemas import CamelModel, UtcDatetime
from src.workspace.hitl.models import HitlReviewDecision, HitlReviewStatus


class DecisionRequest(CamelModel):
    decision: HitlReviewDecision
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = None

    @model_validator(mode="after")
    def says_what_to_change(self) -> Self:
        if self.decision == HitlReviewDecision.REQUESTED_CHANGES and not self.reason:
            raise ValueError("Say what must change")
        return self


class Snapshot(CamelModel):
    """The requirement as it was scored."""

    ticket_key: str
    title: str
    description: str
    acceptance_criteria: list[str]
    reason: str
    improvements: list[str]
    # Who hears about requested changes
    requested_by: UUID


class ReviewResponse(CamelModel):
    id: UUID
    tenant_id: UUID
    jira_ticket_id: UUID
    initial_score: float | None
    requirement_snapshot: dict[str, Any] | None
    assigned_to: UUID
    status: HitlReviewStatus
    decision: HitlReviewDecision | None
    decision_reason: str | None
    decided_by: UUID | None
    decided_at: UtcDatetime | None
    expires_at: UtcDatetime | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


class ReviewStats(CamelModel):
    pending: int
    resolved: int
    expired: int
    avg_resolution_hours: float
