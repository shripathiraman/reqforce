from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.pipeline.requirement_workflow.models import (
    RequirementWorkflowState,
    WorkflowNode,
    WorkflowStatus,
)
from src.workspace.hitl.models import HitlReview, HitlReviewDecision, HitlReviewStatus

router = APIRouter(prefix="/requirements", tags=["requirement-workflow"])


class StartWorkflowRequest(BaseModel):
    jiraTicketId: UUID


class HitlDecisionRequest(BaseModel):
    decision: HitlReviewDecision
    reason: str | None = None


def _ser_wf(w: RequirementWorkflowState) -> dict[str, Any]:
    return {
        "id": str(w.id),
        "tenantId": str(w.tenant_id),
        "jiraTicketId": str(w.jira_ticket_id),
        "workflowState": w.workflow_state,
        "currentNode": w.current_node.value if hasattr(w.current_node, "value") else str(w.current_node),
        "previousNodes": w.previous_nodes or [],
        "status": w.status.value if hasattr(w.status, "value") else str(w.status),
        "nextAction": w.next_action,
        "retryCount": w.retry_count,
        "lastError": w.last_error,
        "langfuseTraceId": w.langfuse_trace_id,
        "createdAt": w.created_at.isoformat() if w.created_at else None,
        "updatedAt": w.updated_at.isoformat() if w.updated_at else None,
    }


@router.post("/workflow/start", status_code=status.HTTP_201_CREATED)
async def start_workflow(
    dto: StartWorkflowRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    wf = RequirementWorkflowState(
        tenant_id=UUID(user.tenant_id),
        jira_ticket_id=dto.jiraTicketId,
        workflow_state={"startedBy": user.sub, "jiraTicketId": str(dto.jiraTicketId)},
        current_node=WorkflowNode.EXTRACT,
        previous_nodes=[],
        status=WorkflowStatus.RUNNING,
    )
    db.add(wf)
    await db.commit()
    await db.refresh(wf)
    return _ser_wf(wf)


@router.get("/workflow")
async def list_workflows(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(RequirementWorkflowState).order_by(RequirementWorkflowState.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_ser_wf(w) for w in rows]


@router.get("/workflow/{workflow_id}")
async def get_workflow(
    workflow_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    wf = await db.get(RequirementWorkflowState, workflow_id)
    if wf is None:
        raise NotFoundError("Workflow not found")
    return _ser_wf(wf)


@router.post("/hitl/{hitl_review_id}/decide")
async def decide_hitl(
    hitl_review_id: UUID,
    dto: HitlDecisionRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    review = await db.get(HitlReview, hitl_review_id)
    if review is None:
        raise NotFoundError("HITL review not found")
    review.status = HitlReviewStatus.RESOLVED
    review.decision = dto.decision
    review.decision_reason = dto.reason
    review.decided_by = user.user_id
    review.decided_at = datetime.now(UTC)

    wf = await db.get(RequirementWorkflowState, review.workflow_state_id)
    if wf:
        wf.status = (
            WorkflowStatus.RUNNING
            if dto.decision == HitlReviewDecision.APPROVED
            else WorkflowStatus.FAILED
        )
        wf.next_action = dto.decision.value

    await db.commit()
    return {
        "hitlReviewId": str(review.id),
        "status": review.status.value,
        "decision": review.decision.value,
    }
