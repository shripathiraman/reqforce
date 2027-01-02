from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from src.dependencies import Db, Lead, Tester
from src.pipeline.jira.dependencies import TicketFilter, visible_ticket
from src.pipeline.jira.models import JiraTicket
from src.pipeline.queue import send
from src.pipeline.requirement_scoring import service
from src.pipeline.requirement_scoring.limits import load_limits
from src.pipeline.requirement_scoring.schemas import (
    BatchScoreRequest,
    BatchScoreResponse,
    ScoreRecord,
    ScoreResponse,
    SimulateScoreRequest,
)
from src.pipeline.tasks import rescore_ticket
from src.platform.llm.dependencies import Llm

router = APIRouter(prefix="/requirement-scoring", tags=["requirement-scoring"])


@router.post("/{ticket_id}/score", response_model_exclude_none=True)
async def score_ticket(
    user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db, llm: Llm
) -> ScoreResponse:
    return await service.score_ticket(db, llm, ticket, user)


@router.post("/{ticket_id}/simulate", response_model_exclude_none=True)
async def simulate_score(
    dto: SimulateScoreRequest,
    user: Tester,
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
    db: Db,
    llm: Llm,
) -> ScoreResponse:
    """Scores the draft text in place of the ticket's description, and saves nothing."""
    return await service.simulate_score(db, llm, ticket, dto.description_override, user)


@router.post("/batch")
async def batch_score(
    dto: BatchScoreRequest, user: Lead, visible: TicketFilter, db: Db, llm: Llm
) -> BatchScoreResponse:
    """Sends one job per ticket to the worker."""
    await llm.require_key(user.user_id)
    ticket_ids = await service.visible_ids(db, dto.ticket_ids, visible)
    await send(rescore_ticket, ticket_ids, user.user_id)
    return BatchScoreResponse(accepted=True, count=len(ticket_ids))


@router.get("/{ticket_id}", response_model_exclude_none=True)
async def get_ticket_evaluation(
    ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> ScoreResponse:
    score = service.stored_score(ticket, await load_limits(db))
    score.outdated_because = await service.outdated_because(db, ticket)
    return score


@router.get("/{ticket_id}/history", response_model_exclude_none=True)
async def get_score_history(
    ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> list[ScoreRecord]:
    """The latest score first. Scores from before 2027-01 are not in it."""
    return await service.score_history(db, ticket.id)
