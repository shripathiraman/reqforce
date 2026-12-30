from __future__ import annotations

from typing import Any
from uuid import UUID

from src.schemas import CamelModel, UtcDatetime
from src.workspace.hitl.models import HitlReviewDecision, HitlReviewStatus


class ReviewResponse(CamelModel):
    id: UUID
    tenant_id: UUID
    workflow_state_id: UUID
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
