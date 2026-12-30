"""Start the processing of tickets: after a sync, or because a person asks for it."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import timedelta
from uuid import UUID

import httpx
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.security import CurrentUser
from src.pipeline.generator.jobs import ensure_job, send_generation
from src.pipeline.jira.models import JiraProject, JiraTicket, JiraTicketStatus
from src.pipeline.jira.schemas import SyncError, SyncResult
from src.pipeline.jira.sync import resync_tickets, sync_projects, sync_ticket
from src.pipeline.lifecycle import restart
from src.pipeline.parser.schemas import ProcessTicketsResponse, TicketError
from src.pipeline.queue import QueueUnavailableError, send
from src.pipeline.tasks import process_ticket
from src.platform.llm.service import LlmService
from src.workspace.hitl.reviews import end_obsolete_reviews

# A job is long done by then, so the ticket was left behind
LOST_AFTER = timedelta(hours=1)


async def _waiting_tickets(db: AsyncSession, project: JiraProject) -> list[UUID]:
    lost = JiraTicket.status.in_([JiraTicketStatus.PARSING, JiraTicketStatus.SCORING]) & (
        JiraTicket.updated_at < func.now() - LOST_AFTER
    )
    return list(
        await db.scalars(
            select(JiraTicket.id)
            .where(
                JiraTicket.project_id == project.id,
                (JiraTicket.status == JiraTicketStatus.READY_FOR_PARSING) | lost,
            )
            .order_by(JiraTicket.created_at)
        )
    )


async def _lost_generations(db: AsyncSession, project: JiraProject, starter: UUID) -> list[UUID]:
    """Tickets whose test cases should be there by now. Each gets a job if it has none."""
    tickets = await db.scalars(
        select(JiraTicket)
        .where(
            JiraTicket.project_id == project.id,
            JiraTicket.status.in_([JiraTicketStatus.GENERATION_QUEUED, JiraTicketStatus.GENERATING]),
            JiraTicket.parsed_fields.is_not(None),
            JiraTicket.updated_at < func.now() - LOST_AFTER,
        )
        .order_by(JiraTicket.created_at)
        .with_for_update()
    )
    found = []
    for ticket in tickets:
        await ensure_job(db, ticket, starter)
        found.append(ticket.id)
    return found


async def sync_and_process(
    db: AsyncSession,
    jira: httpx.AsyncClient,
    projects: Sequence[JiraProject],
    *,
    user_id: UUID | None = None,
    only_updated: bool = False,
) -> SyncResult:
    """Download tickets, then start those that wait in projects with automatic processing."""
    result = await sync_projects(db, jira, projects, user_id=user_id, only_updated=only_updated)
    await _start_waiting(db, projects, user_id, result)
    return result


async def resync_and_process(
    db: AsyncSession,
    jira: httpx.AsyncClient,
    ticket_ids: Sequence[UUID],
    visible: ColumnElement[bool],
    user_id: UUID,
) -> SyncResult:
    """The same for tickets that a person chose."""
    result, projects = await resync_tickets(db, jira, ticket_ids, visible, user_id)
    await _start_waiting(db, projects, user_id, result)
    return result


async def sync_and_process_ticket(
    db: AsyncSession, jira: httpx.AsyncClient, project: JiraProject, key: str
) -> SyncResult:
    """The same for a ticket that Jira said has changed."""
    synced = await sync_ticket(db, jira, project, key)
    result = SyncResult(synced=synced, projects=[project.project_key], errors=[])
    if synced:
        await _start_waiting(db, [project], None, result)
    return result


async def _start_waiting(
    db: AsyncSession, projects: Sequence[JiraProject], user_id: UUID | None, result: SyncResult
) -> None:
    for project in projects:
        if project.sync_mode != "auto":
            continue
        starter = user_id or project.created_by
        waiting = await _waiting_tickets(db, project)
        without_tests = await _lost_generations(db, project, starter)
        await db.commit()
        try:
            await send(process_ticket, waiting, starter)
            await send_generation(without_tests, starter)
        except QueueUnavailableError as error:
            result.errors.append(SyncError(projectKey=project.project_key, error=error.message))


async def process_tickets(
    db: AsyncSession,
    llm: LlmService,
    ticket_ids: Sequence[UUID],
    visible: ColumnElement[bool],
    user: CurrentUser,
) -> ProcessTicketsResponse:
    """Start the chosen tickets from the beginning."""
    await llm.require_key(user.user_id)
    found = await db.scalars(
        select(JiraTicket).where(JiraTicket.id.in_(ticket_ids), visible).with_for_update()
    )
    tickets = {ticket.id: ticket for ticket in found}
    started: list[UUID] = []
    errors: list[TicketError] = []
    for ticket_id in dict.fromkeys(ticket_ids):
        ticket = tickets.get(ticket_id)
        if ticket is None:
            errors.append(TicketError(ticket_id=ticket_id, error="Ticket not found"))
        elif ticket.status == JiraTicketStatus.GENERATING:
            error = f"Test cases of {ticket.jira_key} are being generated"
            errors.append(TicketError(ticket_id=ticket_id, error=error))
        else:
            restart(ticket)
            started.append(ticket_id)
    await end_obsolete_reviews(db)
    await db.commit()
    await send(process_ticket, started, user.user_id)
    return ProcessTicketsResponse(processed=len(started), errors=errors)
