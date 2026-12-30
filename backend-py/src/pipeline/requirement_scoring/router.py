from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from src.dependencies import Db, Lead, Tester
from src.pipeline.jira.dependencies import TicketFilter, visible_ticket
from src.pipeline.jira.models import JiraTicket
from src.pipeline.requirement_scoring import service
from src.pipeline.requirement_scoring.schemas import (
    BatchScoreRequest,
    BatchScoreResponse,
    ScoreResponse,
    SimulateScoreRequest,
)

router = APIRouter(prefix="/requirement-scoring", tags=["requirement-scoring"])


@router.post("/{ticket_id}/score", response_model_exclude_none=True)
async def score_ticket(
    _user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> ScoreResponse:
    return await service.score_ticket(db, ticket)


@router.post("/{ticket_id}/simulate", response_model_exclude_none=True)
async def simulate_score(
    dto: SimulateScoreRequest,
    _user: Tester,
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
) -> ScoreResponse:
    """Scores the draft text in place of the ticket's description, and saves nothing."""
    return service.simulate_score(ticket, dto.description_override)


@router.post("/batch")
async def batch_score(
    dto: BatchScoreRequest, _user: Lead, visible: TicketFilter, db: Db
) -> BatchScoreResponse:
    count = await service.score_batch(db, dto.ticket_ids, visible)
    return BatchScoreResponse(accepted=True, count=count)


@router.get("/{ticket_id}", response_model_exclude_none=True)
async def get_ticket_evaluation(
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
) -> ScoreResponse:
    return service.stored_score(ticket)
