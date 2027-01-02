"""Reading Jira tickets: the list with its filters, one ticket, and the counters."""

from __future__ import annotations

from typing import Any

from sqlalchemy import ColumnElement, and_, distinct, func, or_, select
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
from src.pipeline.requirement_scoring.limits import ScoreLimits, load_limits
from src.platform.settings.service import get_jira_workspace_config
from src.schemas import paginate


def _with_label(label: ScoreLabel, limits: ScoreLimits) -> ColumnElement[bool]:
    """The tickets for which `ScoreLimits.label` gives this label."""
    score = JiraTicket.requirement_score
    if label == "Unscored":
        return score.is_(None)
    needs_person = func.coalesce(JiraTicket.hitl_required, False)
    between = and_(score > limits.rejected_up_to, score < limits.ready_from)
    if label == "Needs a person":
        return and_(score.is_not(None), or_(needs_person, between))
    ready = score >= limits.ready_from
    return and_(ready if label == "Ready" else score <= limits.rejected_up_to, ~needs_person)


async def list_tickets(
    db: AsyncSession, visible: ColumnElement[bool], filters: TicketFilters
) -> TicketListResponse:
    limits = await load_limits(db)
    conditions = [visible, *_conditions(filters, limits)]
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
            TicketResponse.model_validate(_fields(ticket, key, base_url, limits, TicketResponse))
            for ticket, key in rows
        ],
        pagination=paginate(filters.page, filters.page_size, total),
    )


def _conditions(filters: TicketFilters, limits: ScoreLimits) -> list[ColumnElement[bool]]:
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
        conditions.append(_with_label(filters.req_score_label, limits))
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
        _fields(ticket, key, await _jira_url(db), await load_limits(db), TicketDetailResponse)
    )


async def _jira_url(db: AsyncSession) -> str:
    return (await get_jira_workspace_config(db)).jira_base_url.rstrip("/")


def _fields(
    ticket: JiraTicket,
    project_key: str | None,
    base_url: str,
    limits: ScoreLimits,
    schema: type[TicketResponse]
) -> dict[str, Any]:
    computed = {
        "project_key": project_key,
        "external_url": f"{base_url}/browse/{ticket.jira_key}" if base_url else None,
        "requirement_evaluation": ticket.readable_evaluation,
        "requirement_score_label": limits.label(
            ticket.requirement_score, bool(ticket.hitl_required)
        ),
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
