from __future__ import annotations

from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from src.schemas import CamelModel

CoverageStatus = Literal["covered", "partial", "missing"]


class TicketCoverageItem(BaseModel):
    ticketId: str
    title: str
    module: str | None
    priority: str | None
    testCount: int
    expectedCount: int
    score: float
    status: CoverageStatus
    gaps: dict[str, Any] | None


class ModuleCoverageItem(BaseModel):
    name: str
    totalTickets: int
    coveredCount: int
    partialCount: int
    missingCount: int
    score: int


class CoverageSummaryResponse(BaseModel):
    modules: list[ModuleCoverageItem]


class GenerateMissingRequest(CamelModel):
    ticket_id: UUID
