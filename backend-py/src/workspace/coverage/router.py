from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.workspace.coverage.models import TicketCoverage
from src.workspace.coverage.schemas import CoverageSummaryResponse, TicketCoverageItem
from src.workspace.coverage.service import list_ticket_coverage, summarise_modules

router = APIRouter(prefix="/coverage", tags=["coverage"])

SignedIn = Annotated[CurrentUser, Depends(get_current_user)]
Db = Annotated[AsyncSession, Depends(get_db)]


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


@router.get("/summary")
async def get_coverage_summary(_user: SignedIn, db: Db) -> CoverageSummaryResponse:
    return await summarise_modules(db)


@router.get("/tickets")
async def get_ticket_coverage(_user: SignedIn, db: Db) -> list[TicketCoverageItem]:
    return await list_ticket_coverage(db)


@router.get("/gaps/{ticket_id}")
async def get_coverage_gaps(
    ticket_id: str,
    _user: SignedIn,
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
    dto: GenericPayload,
    _user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead", "qa_tester"))],
) -> dict[str, Any]:
    return {"queued": True, "payload": dto.model_dump()}
