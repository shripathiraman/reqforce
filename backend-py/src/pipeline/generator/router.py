from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from src.dependencies import Db, Tester, User
from src.pipeline.generator import jobs, reading
from src.pipeline.generator.models import GenerationJob
from src.pipeline.generator.reading import visible_job
from src.pipeline.generator.schemas import (
    BatchGenerationResponse,
    JobFilters,
    JobListResponse,
    JobResponse,
    JobStatsResponse,
    MessageResponse,
    QueueGenerationRequest,
    QueueGenerationResponse,
)
from src.pipeline.jira.dependencies import TicketFilter
from src.platform.llm.dependencies import Llm

router = APIRouter(prefix="/generation", tags=["generation"])


@router.post("/queue", status_code=status.HTTP_201_CREATED)
async def queue_generation(
    dto: QueueGenerationRequest, user: Tester, visible: TicketFilter, db: Db, llm: Llm
) -> QueueGenerationResponse:
    """One job per ticket for the worker."""
    await llm.require_key(user.user_id)
    return await jobs.queue_tickets(db, dto.ticket_ids, visible, user, dto.options)


@router.post("/batch", status_code=status.HTTP_201_CREATED)
async def queue_batch_generation(
    dto: QueueGenerationRequest, user: Tester, visible: TicketFilter, db: Db, llm: Llm
) -> BatchGenerationResponse:
    """The same, with a shorter answer."""
    queued = await queue_generation(dto, user, visible, db, llm)
    return BatchGenerationResponse(
        queued=len(queued.jobs), job_ids=[job.job_id for job in queued.jobs], errors=queued.errors
    )


@router.get("/queue")
async def get_queue(
    filters: Annotated[JobFilters, Query()], visible: TicketFilter, db: Db
) -> JobListResponse:
    return await reading.list_jobs(db, visible, filters)


@router.get("/queue/stats")
async def get_queue_stats(visible: TicketFilter, db: Db) -> JobStatsResponse:
    return await reading.job_stats(db, visible)


@router.get("/queue/{job_id}")
async def get_job(
    _user: User, job: Annotated[GenerationJob, Depends(visible_job)], db: Db
) -> JobResponse:
    return await reading.job_detail(db, job)


@router.post("/queue/{job_id}/cancel")
async def cancel_job(
    _user: Tester,
    job: Annotated[GenerationJob, Depends(visible_job)],
    visible: TicketFilter,
    db: Db,
) -> MessageResponse:
    await jobs.cancel(db, job, visible)
    return MessageResponse(message="Job cancelled")


@router.post("/queue/{job_id}/retry")
async def retry_job(
    user: Tester,
    job: Annotated[GenerationJob, Depends(visible_job)],
    visible: TicketFilter,
    db: Db,
    llm: Llm,
) -> MessageResponse:
    await llm.require_key(user.user_id)
    await jobs.retry(db, job, visible, user)
    return MessageResponse(message="Job queued again")
