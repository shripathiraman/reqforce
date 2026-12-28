from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, require_roles
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus

router = APIRouter(prefix="/parser", tags=["parser"])


class ParseTicketRequest(BaseModel):
    ticketId: UUID


@router.post("/parse")
async def parse_ticket(
    dto: ParseTicketRequest,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    ticket = await db.get(JiraTicket, dto.ticketId)
    if ticket is None:
        raise NotFoundError("Jira ticket not found")

    parsed = {
        "summary": ticket.summary,
        "description": ticket.description or "",
        "acceptanceCriteria": ticket.acceptance_criteria or [],
        "module": ticket.module or "general",
    }
    ticket.parsed_fields = parsed
    ticket.parsed_at = datetime.now(UTC)
    ticket.status = JiraTicketStatus.SCORING
    await db.commit()
    return {"ticketId": str(ticket.id), "status": ticket.status.value, "parsedFields": parsed}
