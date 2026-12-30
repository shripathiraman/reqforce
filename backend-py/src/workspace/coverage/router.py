from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from sqlalchemy import select

from src.dependencies import Db, Tester, User
from src.pipeline.generator import jobs
from src.pipeline.generator.schemas import JobOptions, QueueGenerationResponse
from src.pipeline.jira.dependencies import TicketFilter
from src.platform.llm.dependencies import Llm
from src.workspace.coverage.models import TicketCoverage
from src.workspace.coverage.schemas import (
    CoverageSummaryResponse,
    GenerateMissingRequest,
    TicketCoverageItem,
)
from src.workspace.coverage.service import list_ticket_coverage, summarise_modules

router = APIRouter(prefix="/coverage", tags=["coverage"])

@router.get("/summary")
async def get_coverage_summary(_user: User, db: Db) -> CoverageSummaryResponse:
    return await summarise_modules(db)


@router.get("/tickets")
async def get_ticket_coverage(_user: User, db: Db) -> list[TicketCoverageItem]:
    return await list_ticket_coverage(db)


@router.get("/gaps/{ticket_id}")
async def get_coverage_gaps(
    ticket_id: str,
    _user: User,
    db: Db,
) -> dict[str, Any]:
    row = (
        await db.execute(select(TicketCoverage).where(TicketCoverage.ticket_id == ticket_id))
    ).scalar_one_or_none()
    if row is None:
        return {"ticketId": ticket_id, "gaps": [], "coverageScore": 0.0}
    return {
        "ticketId": row.ticket_id,
        "coverageScore": float(row.coverage_score),
        "coverageStatus": row.coverage_status,
        "gapAnalysis": row.gap_analysis,
    }


@router.post("/generate-missing")
async def generate_missing_coverage(
    dto: GenerateMissingRequest, user: Tester, visible: TicketFilter, db: Db, llm: Llm
) -> QueueGenerationResponse:
    """Test cases for what the ticket's existing ones do not cover."""
    await llm.require_key(user.user_id)
    options = JobOptions(missing_only=True)
    return await jobs.queue_tickets(db, [dto.ticket_id], visible, user, options)
