from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.pipeline.jira.models import JiraTicket

router = APIRouter(prefix="/requirement-scoring", tags=["requirement-scoring"])


class BatchScoreRequest(BaseModel):
    ticketIds: list[UUID] = Field(min_length=1)


class SimulateScoreRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    rules: list[dict[str, Any]] | None = None


def _heuristic_score(ticket: JiraTicket) -> dict[str, Any]:
    score = 0
    max_score = 9
    checks = []
    if ticket.summary and len(ticket.summary.strip()) >= 10:
        score += 3
        checks.append({"rule": "Clear Summary", "passed": True, "points": 3})
    else:
        checks.append({"rule": "Clear Summary", "passed": False, "points": 0})
    if ticket.description and len(ticket.description.strip()) >= 20:
        score += 3
        checks.append({"rule": "Detailed Description", "passed": True, "points": 3})
    else:
        checks.append({"rule": "Detailed Description", "passed": False, "points": 0})
    if ticket.acceptance_criteria:
        score += 3
        checks.append({"rule": "Has Acceptance Criteria", "passed": True, "points": 3})
    else:
        checks.append({"rule": "Has Acceptance Criteria", "passed": False, "points": 0})
    pct = round((score / max_score) * 100)
    strategy = "READY" if score >= 7 else ("QUICK_FIX" if score >= 4 else "MAJOR_REVISION")
    return {"score": score, "maxScore": max_score, "scorePct": pct, "strategy": strategy, "checks": checks}


@router.post("/{ticket_id}/score")
async def score_ticket(
    ticket_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    evaluation = _heuristic_score(ticket)
    ticket.requirement_score = evaluation["score"]
    ticket.requirement_score_pct = evaluation["scorePct"]
    ticket.requirement_evaluation = evaluation
    ticket.requirement_scored_at = datetime.now(UTC)
    await db.commit()
    return {"ticketId": str(ticket.id), **evaluation}


@router.post("/{ticket_id}/simulate")
async def simulate_score(
    ticket_id: UUID,
    _dto: SimulateScoreRequest,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    return {"ticketId": str(ticket.id), "simulated": True, **_heuristic_score(ticket)}


@router.post("/batch")
async def batch_score(
    dto: BatchScoreRequest,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    results = []
    for tid in dto.ticketIds:
        ticket = await db.get(JiraTicket, tid)
        if ticket is None:
            continue
        evaluation = _heuristic_score(ticket)
        ticket.requirement_score = evaluation["score"]
        ticket.requirement_score_pct = evaluation["scorePct"]
        ticket.requirement_evaluation = evaluation
        ticket.requirement_scored_at = datetime.now(UTC)
        results.append({"ticketId": str(ticket.id), **evaluation})
    await db.commit()
    return {"scoredCount": len(results), "results": results}


@router.get("/{ticket_id}")
async def get_ticket_evaluation(
    ticket_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, ticket_id)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")
    return {
        "ticketId": str(ticket.id),
        "score": ticket.requirement_score,
        "scorePct": ticket.requirement_score_pct,
        "scoredAt": ticket.requirement_scored_at.isoformat() if ticket.requirement_scored_at else None,
        "evaluation": ticket.requirement_evaluation,
    }
