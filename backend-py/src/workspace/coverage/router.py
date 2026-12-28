from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.workspace.coverage.models import ModuleCoverage, TicketCoverage

router = APIRouter(prefix="/coverage", tags=["coverage"])


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


@router.get("/summary")
async def get_coverage_summary(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rows = (await db.execute(select(ModuleCoverage))).scalars().all()
    return {
        "modules": [
            {
                "id": str(r.id),
                "moduleName": r.module_name,
                "sprintId": r.sprint_id,
                "totalTickets": r.total_tickets,
                "coveredTickets": r.covered_tickets,
                "partialTickets": r.partial_tickets,
                "missingTickets": r.missing_tickets,
                "avgCoverageScore": float(r.avg_coverage_score),
            }
            for r in rows
        ],
        "totalModules": len(rows),
    }


@router.get("/tickets")
async def get_ticket_coverage(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (await db.execute(select(TicketCoverage).order_by(TicketCoverage.updated_at.desc()))).scalars().all()
    return [
        {
            "id": str(r.id),
            "ticketId": r.ticket_id,
            "ticketTitle": r.ticket_title,
            "module": r.module,
            "priority": r.priority,
            "testCaseCount": r.test_case_count,
            "expectedTestCount": r.expected_test_count,
            "coverageScore": float(r.coverage_score),
            "coverageStatus": r.coverage_status,
            "gapAnalysis": r.gap_analysis,
        }
        for r in rows
    ]


@router.get("/gaps/{ticket_id}")
async def get_coverage_gaps(
    ticket_id: str,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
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
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
) -> dict[str, Any]:
    return {"queued": True, "payload": dto.model_dump()}
