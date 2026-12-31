from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.tracking import pause, record
from src.dependencies import Db, Lead, Tester, User
from src.exceptions import BadRequestError
from src.identity.security import CurrentUser, require_roles
from src.langfuse_client import get_system_prompt
from src.pipeline import lifecycle
from src.pipeline.generator.jobs import close_job, ensure_job, send_generation
from src.pipeline.intake import resync_and_process, sync_and_process
from src.pipeline.jira import tickets
from src.pipeline.jira.dependencies import (
    JiraClient,
    ProjectFilter,
    TicketFilter,
    visible_project,
    visible_ticket,
)
from src.pipeline.jira.models import (
    JiraProject,
    JiraTicket,
)
from src.pipeline.jira.polling import set_polling_interval
from src.pipeline.jira.prompt_preview import fetch_sample_issue, jira_field_ids, render_preview
from src.pipeline.jira.schemas import (
    FieldAssignment,
    PollingResponse,
    PromptPreviewRequest,
    PromptPreviewResponse,
    ResyncRequest,
    SyncResult,
    TicketDetailResponse,
    TicketFilters,
    TicketListResponse,
    TicketStatsResponse,
    UpdatePollingRequest,
)
from src.pipeline.jira.sync import require_jira_credentials
from src.pipeline.queue import send
from src.pipeline.tasks import process_ticket
from src.platform.llm.dependencies import Llm
from src.workspace.hitl.decisions import decide
from src.workspace.hitl.reviews import end_obsolete_reviews
from src.workspace.hitl.schemas import DecisionRequest

jira_router = APIRouter(prefix="/jira", tags=["jira"])
jira_tickets_router = APIRouter(prefix="/jira-tickets", tags=["jira"])


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


# ── Tickets ──────────────────────────────────────────────────────────
@jira_router.get("/tickets")
async def list_tickets(
    filters: Annotated[TicketFilters, Query()], visible: TicketFilter, db: Db
) -> TicketListResponse:
    return await tickets.list_tickets(db, visible, filters)


@jira_router.get("/tickets/stats")
@jira_tickets_router.get("/stats")
async def get_tickets_stats(
    visible: TicketFilter, visible_projects: ProjectFilter, db: Db
) -> TicketStatsResponse:
    return await tickets.ticket_stats(db, visible, visible_projects)


@jira_router.get("/tickets/{ticket_id}")
async def get_ticket(
    ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    return await tickets.ticket_detail(db, ticket)


@jira_router.patch("/tickets/{ticket_id}")
async def update_ticket(
    dto: GenericPayload,
    _user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead", "qa_tester"))],
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
    db: Db,
) -> TicketDetailResponse:
    data = dto.model_dump(exclude_unset=True)
    if "summary" in data:
        ticket.summary = data["summary"]
    if "description" in data:
        ticket.description = data["description"]
    if "module" in data:
        ticket.module = data["module"]
    if "acceptanceCriteria" in data:
        ticket.acceptance_criteria = data["acceptanceCriteria"]
    await db.commit()
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


async def _saved(db: AsyncSession, ticket: JiraTicket) -> TicketDetailResponse:
    await db.commit()
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


async def _generate(db: AsyncSession, ticket: JiraTicket, user: User) -> TicketDetailResponse:
    await ensure_job(db, ticket, user.user_id)
    saved = await _saved(db, ticket)
    await send_generation([ticket.id], user.user_id)
    return saved


@jira_router.post("/tickets/{ticket_id}/review")
async def review_ticket(
    dto: DecisionRequest,
    user: Lead,
    ticket: Annotated[JiraTicket, Depends(visible_ticket)],
    db: Db,
) -> TicketDetailResponse:
    """An approved ticket goes on to the generation of its test cases."""
    await decide(db, ticket, user, dto)
    await db.refresh(ticket)
    return await tickets.ticket_detail(db, ticket)


@jira_router.post("/tickets/{ticket_id}/cancel")
async def cancel_ticket(
    _user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    lifecycle.cancel(ticket)
    await close_job(db, ticket.id)
    await end_obsolete_reviews(db)
    return await _saved(db, ticket)


@jira_router.post("/tickets/{ticket_id}/reprocess")
async def reprocess_ticket(
    user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db, llm: Llm
) -> TicketDetailResponse:
    """Clears the results and sends the ticket to the worker."""
    await llm.require_key(user.user_id)
    lifecycle.reprocess(ticket)
    saved = await _saved(db, ticket)
    await send(process_ticket, [ticket.id], user.user_id)
    return saved


@jira_router.post("/tickets/{ticket_id}/requeue")
async def requeue_ticket(
    user: Tester, ticket: Annotated[JiraTicket, Depends(visible_ticket)], db: Db
) -> TicketDetailResponse:
    lifecycle.requeue(ticket)
    return await _generate(db, ticket, user)


# ── Projects & Sync ──────────────────────────────────────────────────
@jira_router.post("/projects/{key}/prompt-preview")
async def project_prompt_preview(
    dto: PromptPreviewRequest,
    _user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    jira: JiraClient,
    db: Db,
) -> PromptPreviewResponse:
    assignments = dto.fieldsToExtract
    if assignments is None:
        assignments = [FieldAssignment.model_validate(a) for a in proj.fields_to_extract if isinstance(a, dict)]
    credentials = await require_jira_credentials(db)
    issue = await fetch_sample_issue(jira, credentials, proj, jira_field_ids(assignments))
    system_prompt = await run_in_threadpool(get_system_prompt, "requirement_parser_system")
    return render_preview(proj.project_key, assignments, issue, system_prompt["prompt"])


@jira_router.put("/polling")
async def update_polling(
    dto: UpdatePollingRequest,
    user: Annotated[CurrentUser, Depends(require_roles("admin"))],
    db: Db,
) -> PollingResponse:
    return await set_polling_interval(db, dto.intervalMinutes, user)


async def _recorded(db: AsyncSession, result: SyncResult) -> SyncResult:
    """One audit entry for a download, not one for each ticket."""
    record(
        db,
        AuditActionType.EDIT,
        AuditEntityType.JIRA_TICKET,
        f"sync:{','.join(result.projects)}"[:255],
        after={"synced": result.synced, "errors": [error.error for error in result.errors]},
    )
    await db.commit()
    return result


@jira_router.post("/projects/sync")
async def sync_all_projects(
    user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead"))],
    jira: JiraClient,
    db: Db,
) -> SyncResult:
    projects = (
        (await db.execute(select(JiraProject).order_by(JiraProject.project_key))).scalars().all()
    )
    if not projects:
        raise BadRequestError("Add a Jira project before you sync")
    pause(db)
    result = await sync_and_process(db, jira, projects, user_id=user.user_id)
    return await _recorded(db, result)


@jira_router.post("/projects/{key}/sync")
async def sync_single_project(
    user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead"))],
    proj: Annotated[JiraProject, Depends(visible_project)],
    jira: JiraClient,
    db: Db,
) -> SyncResult:
    pause(db)
    result = await sync_and_process(db, jira, [proj], user_id=user.user_id)
    return await _recorded(db, result)


@jira_router.post("/projects/resync")
async def resync_selected_tickets(
    dto: ResyncRequest,
    user: Lead,
    visible: TicketFilter,
    jira: JiraClient,
    db: Db,
) -> SyncResult:
    pause(db)
    result = await resync_and_process(db, jira, dto.ticket_ids, visible, user.user_id)
    return await _recorded(db, result)


@jira_router.post("/validate-token")
async def validate_jira_token(
    dto: GenericPayload,
    _user: User,
) -> dict[str, Any]:
    token = str(dto.model_dump().get("token", "")).strip()
    return {"valid": bool(token), "message": "Token format checked" if token else "Empty token"}
