"""Reading generation jobs: the list, one job, and the counters."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import ColumnElement, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.dependencies import Db
from src.exceptions import NotFoundError
from src.pipeline.generator.jobs import OPEN
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.generator.schemas import (
    JobFilters,
    JobListResponse,
    JobResponse,
    JobStatsResponse,
)
from src.pipeline.jira.dependencies import TicketFilter
from src.pipeline.jira.models import JiraTicket
from src.platform.token_usage.models import TokenUsage, TokenUsageActionType
from src.schemas import paginate


async def visible_job(job_id: UUID, visible: TicketFilter, db: Db) -> GenerationJob:
    job = await db.scalar(
        select(GenerationJob)
        .join(JiraTicket, JiraTicket.id == GenerationJob.ticket_id)
        .where(GenerationJob.id == job_id, visible)
    )
    if job is None:
        raise NotFoundError("Generation job not found")
    return job


def _response(job: GenerationJob, key: str, summary: str) -> JobResponse:
    columns = {column.key: getattr(job, column.key) for column in GenerationJob.__table__.columns}
    return JobResponse(**columns, ticket_key=key, ticket_summary=summary)


async def list_jobs(
    db: AsyncSession, visible: ColumnElement[bool], filters: JobFilters
) -> JobListResponse:
    conditions = [visible]
    if filters.status:
        conditions.append(GenerationJob.status == filters.status)
    if filters.search:
        conditions.append(
            or_(
                JiraTicket.jira_key.icontains(filters.search, autoescape=True),
                JiraTicket.summary.icontains(filters.search, autoescape=True),
            )
        )
    found = (
        select(GenerationJob, JiraTicket.jira_key, JiraTicket.summary)
        .join(JiraTicket, JiraTicket.id == GenerationJob.ticket_id)
        .where(*conditions)
    )
    total = await db.scalar(select(func.count()).select_from(found.subquery())) or 0
    rows = await db.execute(
        found.order_by(GenerationJob.created_at.desc(), GenerationJob.id)
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    )
    return JobListResponse(
        data=[_response(*row) for row in rows],
        pagination=paginate(filters.page, filters.page_size, total),
    )


async def job_detail(db: AsyncSession, job: GenerationJob) -> JobResponse:
    ticket = await db.get_one(JiraTicket, job.ticket_id)
    return _response(job, ticket.jira_key, ticket.summary)


async def job_stats(db: AsyncSession, visible: ColumnElement[bool]) -> JobStatsResponse:
    tickets = select(JiraTicket.id).where(visible)
    total, active, completed = (
        await db.execute(
            select(
                func.count(),
                func.count().filter(GenerationJob.status.in_(OPEN)),
                func.count().filter(GenerationJob.status == GenerationJobStatus.COMPLETED),
            ).where(GenerationJob.ticket_id.in_(tickets))
        )
    ).one()
    cost = await db.scalar(
        select(func.sum(TokenUsage.cost_euro)).where(
            TokenUsage.action_type == TokenUsageActionType.GENERATION,
            TokenUsage.related_entity_id.in_(tickets),
        )
    )
    return JobStatsResponse(
        total_jobs=total,
        active_jobs=active,
        success_rate=round(completed / total * 100, 1) if total else 0,
        total_cost=float(cost or 0),
    )
