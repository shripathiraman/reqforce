"""Reading Jira tickets: the list with its filters, one ticket, and the counters."""

from __future__ import annotations

from typing import Any

from sqlalchemy import ColumnElement, and_, distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.jira.models import JiraProject, JiraTicket, JiraTicketStatus
from src.pipeline.jira.schemas import (
    ScoreLabel,
    TicketDetailResponse,
    TicketFilters,
    TicketListResponse,
    TicketResponse,
    TicketStatsResponse,
)
from src.platform.settings.service import get_jira_workspace_config
from src.schemas import paginate

SCORED = JiraTicket.requirement_score.is_not(None)
PCT = func.coalesce(JiraTicket.requirement_score_pct, 0)
SCORE_LABELS: dict[ScoreLabel, ColumnElement[bool]] = {
    "Auto-Generate Ready": and_(SCORED, PCT >= 80),
    "Needs Improvement": and_(SCORED, PCT >= 60, PCT < 80),
    "Poor": and_(SCORED, PCT < 60),
    "Unscored": JiraTicket.requirement_score.is_(None),
}


async def list_tickets(
    db: AsyncSession, visible: ColumnElement[bool], filters: TicketFilters
) -> TicketListResponse:
    conditions = [visible, *_conditions(filters)]
    total = await db.scalar(select(func.count(JiraTicket.id)).where(*conditions)) or 0
    rows = await db.execute(
        select(JiraTicket, JiraProject.project_key)
        .outerjoin(JiraProject, JiraProject.id == JiraTicket.project_id)
        .where(*conditions)
        .order_by(JiraTicket.updated_at.desc(), JiraTicket.id)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    )
    base_url = await _jira_url(db)
    return TicketListResponse(
        data=[
            TicketResponse.model_validate(_fields(ticket, key, base_url, TicketResponse))
            for ticket, key in rows
        ],
        pagination=paginate(filters.page, filters.page_size, total),
    )


def _conditions(filters: TicketFilters) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = []
    if filters.status:
        conditions.append(JiraTicket.status == filters.status)
    if filters.project_id:
        conditions.append(JiraTicket.project_id == filters.project_id)
    if filters.project_key:
        conditions.append(
            JiraTicket.project_id.in_(
                select(JiraProject.id).where(JiraProject.project_key == filters.project_key)
            )
        )
    if filters.issue_type:
        conditions.append(func.lower(JiraTicket.issue_type) == filters.issue_type.lower())
    if filters.priority:
        conditions.append(func.lower(JiraTicket.priority) == filters.priority.lower())
    if filters.module:
        conditions.append(JiraTicket.module == filters.module)
    if filters.req_score_label:
        conditions.append(SCORE_LABELS[filters.req_score_label])
    if filters.search:
        conditions.append(
            JiraTicket.summary.icontains(filters.search, autoescape=True)
            | JiraTicket.description.icontains(filters.search, autoescape=True)
            | JiraTicket.jira_key.icontains(filters.search, autoescape=True)
        )
    return conditions


async def ticket_detail(db: AsyncSession, ticket: JiraTicket) -> TicketDetailResponse:
    project = await db.get(JiraProject, ticket.project_id)
    key = project.project_key if project else None
    return TicketDetailResponse.model_validate(
        _fields(ticket, key, await _jira_url(db), TicketDetailResponse)
    )


async def _jira_url(db: AsyncSession) -> str:
    return (await get_jira_workspace_config(db)).jira_base_url.rstrip("/")


def _fields(
    ticket: JiraTicket, project_key: str | None, base_url: str, schema: type[TicketResponse]
) -> dict[str, Any]:
    computed = {
        "project_key": project_key,
        "external_url": f"{base_url}/browse/{ticket.jira_key}" if base_url else None,
        "requirement_evaluation": ticket.readable_evaluation,
    }
    stored = {name: getattr(ticket, name) for name in schema.model_fields if name not in computed}
    return {**stored, **computed}


async def ticket_stats(
    db: AsyncSession, visible: ColumnElement[bool], visible_projects: ColumnElement[bool]
) -> TicketStatsResponse:
    def with_status(status: JiraTicketStatus) -> ColumnElement[int]:
        return func.count().filter(JiraTicket.status == status)

    total, ready, new = (
        await db.execute(
            select(
                func.count(),
                with_status(JiraTicketStatus.READY_FOR_GENERATION),
                with_status(JiraTicketStatus.NEW),
            )
            .select_from(JiraTicket)
            .where(visible)
        )
    ).one()

    def with_job(*statuses: GenerationJobStatus) -> ColumnElement[int]:
        return func.count(distinct(GenerationJob.ticket_id)).filter(
            GenerationJob.status.in_(statuses)
        )

    generated, in_progress, failed = (
        await db.execute(
            select(
                with_job(GenerationJobStatus.COMPLETED),
                with_job(GenerationJobStatus.QUEUED, GenerationJobStatus.PROCESSING),
                with_job(GenerationJobStatus.FAILED),
            )
            .join(JiraTicket, JiraTicket.id == GenerationJob.ticket_id)
            .where(visible)
        )
    ).one()
    return TicketStatsResponse(
        total=total,
        ready=ready,
        new=new,
        generated=generated,
        in_progress=in_progress,
        failed=failed,
        last_synced_at=await db.scalar(
            select(func.max(JiraProject.last_synced_at)).where(visible_projects)
        ),
    )
