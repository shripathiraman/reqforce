from __future__ import annotations

import math
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import BadRequestError, NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.platform.token_usage.models import TokenUsage, TokenUsageActionType

router = APIRouter(prefix="/generation", tags=["generation"])


class QueueGenerationRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    ticketIds: list[UUID] = Field(min_length=1)
    options: dict[str, Any] | None = None


def _serialize_job(j: GenerationJob) -> dict[str, Any]:
    return {
        "id": str(j.id),
        "ticketId": str(j.ticket_id),
        "userId": str(j.user_id),
        "status": j.status.value if hasattr(j.status, "value") else str(j.status),
        "progress": j.progress,
        "options": j.options,
        "errorMessage": j.error_message,
        "retryCount": j.retry_count,
        "startedAt": j.started_at.isoformat() if j.started_at else None,
        "completedAt": j.completed_at.isoformat() if j.completed_at else None,
        "createdAt": j.created_at.isoformat() if j.created_at else None,
        "updatedAt": j.updated_at.isoformat() if j.updated_at else None,
    }


@router.post("/queue", status_code=status.HTTP_201_CREATED)
async def queue_generation(
    dto: QueueGenerationRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    jobs = []
    for ticket_id in dto.ticketIds:
        job = GenerationJob(
            ticket_id=ticket_id,
            user_id=user.user_id,
            status=GenerationJobStatus.QUEUED,
            options=dto.options,
        )
        db.add(job)
        jobs.append(job)
    await db.commit()
    for j in jobs:
        await db.refresh(j)
    return {"jobs": [_serialize_job(j) for j in jobs], "queuedCount": len(jobs)}


@router.post("/batch", status_code=status.HTTP_201_CREATED)
async def queue_batch_generation(
    dto: QueueGenerationRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    result = await queue_generation(dto, user=user, db=db)
    return {"jobIds": [j["id"] for j in result["jobs"]], "queuedCount": result["queuedCount"]}


@router.get("/queue")
async def get_queue(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    status_filter: GenerationJobStatus | None = Query(default=None, alias="status"),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    filters = [GenerationJob.status == status_filter] if status_filter else []
    count_stmt = select(func.count(GenerationJob.id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    stmt = select(GenerationJob)
    if filters:
        stmt = stmt.where(*filters)
    rows = (
        (
            await db.execute(
                stmt.order_by(GenerationJob.created_at.desc())
                .offset((page - 1) * pageSize)
                .limit(pageSize)
            )
        )
        .scalars()
        .all()
    )
    total_pages = math.ceil(total / pageSize) if total > 0 else 0
    return {
        "data": [_serialize_job(r) for r in rows],
        "pagination": {
            "page": page,
            "pageSize": pageSize,
            "limit": pageSize,
            "total": total,
            "totalPages": total_pages,
        },
        "total": total,
        "page": page,
        "pageSize": pageSize,
        "totalPages": total_pages,
    }


@router.get("/queue/stats")
async def get_queue_stats(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        await db.execute(select(GenerationJob.status, func.count()).group_by(GenerationJob.status))
    ).all()
    counts = {(k.value if hasattr(k, "value") else str(k)): int(v) for k, v in rows if k}
    total = sum(counts.values())
    completed = counts.get("completed", 0)
    cost_raw = (
        await db.execute(
            select(func.coalesce(func.sum(TokenUsage.cost_euro), 0)).where(
                TokenUsage.action_type == TokenUsageActionType.GENERATION
            )
        )
    ).scalar_one()
    return {
        "totalJobs": total,
        "activeJobs": counts.get("queued", 0) + counts.get("processing", 0),
        "successRate": round((completed / total) * 100, 2) if total > 0 else 0.0,
        "totalCost": float(cost_raw or 0),
        "byStatus": counts,
    }


@router.get("/queue/{job_id}")
async def get_job_status(
    job_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    job = await db.get(GenerationJob, job_id)
    if job is None:
        raise NotFoundError("Generation job not found")
    return _serialize_job(job)


@router.post("/queue/{job_id}/cancel")
async def cancel_job(
    job_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    job = await db.get(GenerationJob, job_id)
    if job is None:
        raise NotFoundError("Generation job not found")
    if job.status in {GenerationJobStatus.COMPLETED, GenerationJobStatus.CANCELLED}:
        raise BadRequestError("Job cannot be cancelled")
    job.status = GenerationJobStatus.CANCELLED
    await db.commit()
    return {"message": "Job cancelled successfully"}


@router.post("/queue/{job_id}/retry")
async def retry_job(
    job_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, str]:
    job = await db.get(GenerationJob, job_id)
    if job is None:
        raise NotFoundError("Generation job not found")
    if job.status != GenerationJobStatus.FAILED:
        raise BadRequestError("Only failed jobs can be retried")
    job.status = GenerationJobStatus.QUEUED
    job.retry_count += 1
    job.error_message = None
    await db.commit()
    return {"message": "Job re-queued successfully"}
