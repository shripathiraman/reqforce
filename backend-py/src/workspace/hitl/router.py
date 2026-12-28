from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.workspace.hitl.models import HitlReview

router = APIRouter(prefix="/hitl", tags=["hitl"])


def _ser(r: HitlReview) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "tenantId": str(r.tenant_id),
        "workflowStateId": str(r.workflow_state_id),
        "jiraTicketId": str(r.jira_ticket_id),
        "initialScore": r.initial_score,
        "requirementSnapshot": r.requirement_snapshot,
        "assignedTo": str(r.assigned_to),
        "status": r.status.value if hasattr(r.status, "value") else str(r.status),
        "decision": r.decision.value if r.decision and hasattr(r.decision, "value") else r.decision,
        "decisionReason": r.decision_reason,
        "decidedBy": str(r.decided_by) if r.decided_by else None,
        "decidedAt": r.decided_at.isoformat() if r.decided_at else None,
        "expiresAt": r.expires_at.isoformat() if r.expires_at else None,
        "createdAt": r.created_at.isoformat() if r.created_at else None,
    }


@router.get("/tasks")
async def get_my_tasks(
    user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(HitlReview)
                .where(HitlReview.assigned_to == user.user_id)
                .order_by(HitlReview.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/tasks/all")
async def get_all_tasks(
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (await db.execute(select(HitlReview).order_by(HitlReview.created_at.desc())))
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.get("/tasks/{task_id}")
async def get_task_detail(
    task_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    row = await db.get(HitlReview, task_id)
    if row is None:
        raise NotFoundError("HITL task not found")
    return _ser(row)


@router.get("/stats")
async def get_hitl_stats(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        await db.execute(select(HitlReview.status, func.count()).group_by(HitlReview.status))
    ).all()
    by_status = {(k.value if hasattr(k, "value") else str(k)): int(v) for k, v in rows if k}
    return {"total": sum(by_status.values()), "byStatus": by_status}
