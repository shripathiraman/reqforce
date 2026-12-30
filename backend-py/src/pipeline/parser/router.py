from __future__ import annotations

from fastapi import APIRouter

from src.dependencies import Db, Lead
from src.pipeline.intake import process_tickets
from src.pipeline.jira.dependencies import TicketFilter
from src.pipeline.parser.schemas import ParseTicketsRequest, ProcessTicketsResponse
from src.platform.llm.dependencies import Llm

router = APIRouter(tags=["parser"])


@router.post("/parser/parse")
@router.post("/jira/projects/process")
async def start_tickets(
    dto: ParseTicketsRequest, user: Lead, visible: TicketFilter, db: Db, llm: Llm
) -> ProcessTicketsResponse:
    """Parse, score and route the tickets in the worker. Earlier results are cleared."""
    return await process_tickets(db, llm, dto.ticket_ids, visible, user)
