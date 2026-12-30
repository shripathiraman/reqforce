"""Start, cancel and retry generation jobs. The worker's part is in generation.py."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType
from src.audit.tracking import name_action
from src.celery_app import celery_app
from src.exceptions import BadRequestError
from src.identity.security import CurrentUser
from src.pipeline import lifecycle
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.generator.schemas import (
    GenerationOptions,
    JobOptions,
    JobProgress,
    QueuedJob,
    QueueError,
    QueueGenerationResponse,
)
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus
from src.pipeline.queue import send
from src.workspace.test_cases.models import TestCase, TestCaseStatus

OPEN = (GenerationJobStatus.QUEUED, GenerationJobStatus.PROCESSING)
WAITING = JobProgress(stage="queued", progress=0).model_dump(mode="json", by_alias=True)


async def send_generation(ticket_ids: Iterable[UUID], user_id: UUID) -> None:
    """Hand tickets with an open job to the worker. Commit first."""
    # By name, because the task itself needs this module
    task = celery_app.signature("src.pipeline.tasks.generate_tests", queue="generation")
    await send(task, ticket_ids, user_id)


async def open_job(db: AsyncSession, ticket_id: UUID) -> GenerationJob | None:
    job: GenerationJob | None = await db.scalar(
        select(GenerationJob)
        .where(GenerationJob.ticket_id == ticket_id, GenerationJob.status.in_(OPEN))
        .order_by(GenerationJob.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    return job


async def ensure_job(
    db: AsyncSession, ticket: JiraTicket, user_id: UUID, options: GenerationOptions | None = None
) -> GenerationJob:
    """The ticket's open job, or a new one. Lock the ticket first, and commit afterwards."""
    job = await open_job(db, ticket.id)
    if job is None:
        job = GenerationJob(
            ticket_id=ticket.id,
            user_id=user_id,
            status=GenerationJobStatus.QUEUED,
            options=(options or GenerationOptions()).model_dump(mode="json", by_alias=True),
            progress=WAITING,
        )
        db.add(job)
        await db.flush()
        await db.refresh(job)
    return job


async def locked_ticket(
    db: AsyncSession, ticket_id: UUID, visible: ColumnElement[bool]
) -> JiraTicket:
    ticket = await db.scalar(
        select(JiraTicket).where(JiraTicket.id == ticket_id, visible).with_for_update()
    )
    if ticket is None:
        raise BadRequestError("Ticket not found")
    return ticket


async def queue_tickets(
    db: AsyncSession,
    ticket_ids: Sequence[UUID],
    visible: ColumnElement[bool],
    user: CurrentUser,
    options: GenerationOptions,
) -> QueueGenerationResponse:
    """One job for each ticket that is ready. An error if none is."""
    jobs: list[QueuedJob] = []
    errors: list[QueueError] = []
    for ticket_id in dict.fromkeys(ticket_ids):
        try:
            ticket = await locked_ticket(db, ticket_id, visible)
            lifecycle.queue_generation(ticket)
        except BadRequestError as error:
            errors.append(QueueError(ticket_id=ticket_id, error=error.message))
            continue
        job = await ensure_job(db, ticket, user.user_id, options)
        jobs.append(
            QueuedJob(
                job_id=job.id,
                ticket_id=ticket.id,
                ticket_key=ticket.jira_key,
                status=job.status,
                queued_at=job.created_at,
            )
        )
    if not jobs:
        raise BadRequestError(" ".join(dict.fromkeys(error.error for error in errors)))
    await db.commit()
    await send_generation([job.ticket_id for job in jobs], user.user_id)
    return QueueGenerationResponse(jobs=jobs, errors=errors)


async def regenerate(
    db: AsyncSession, test_case: TestCase, visible: ColumnElement[bool], user: CurrentUser
) -> None:
    """Write one replacement. The test case is archived when the new one is saved."""
    if test_case.status == TestCaseStatus.ARCHIVED:
        raise BadRequestError("This test case is archived already")
    ticket = await locked_ticket(db, test_case.ticket_id, visible)
    if await open_job(db, ticket.id):
        raise BadRequestError(f"Test cases of {ticket.jira_key} are being generated already")
    name_action(db, AuditActionType.REGENERATE)
    lifecycle.queue_generation(ticket)
    await ensure_job(db, ticket, user.user_id, JobOptions(replaces=test_case.id))
    await db.commit()
    await send_generation([ticket.id], user.user_id)


async def close_job(db: AsyncSession, ticket_id: UUID) -> None:
    """Cancel the ticket's open job, if there is one."""
    if job := await open_job(db, ticket_id):
        job.status = GenerationJobStatus.CANCELLED
        job.completed_at = datetime.now(UTC)


async def cancel(db: AsyncSession, job: GenerationJob, visible: ColumnElement[bool]) -> None:
    ticket = await locked_ticket(db, job.ticket_id, visible)
    await db.refresh(job, with_for_update=True)
    if job.status not in OPEN:
        raise BadRequestError(f"You cannot cancel a job with the status '{job.status.value}'")
    job.status = GenerationJobStatus.CANCELLED
    job.completed_at = datetime.now(UTC)
    if ticket.status in {JiraTicketStatus.GENERATION_QUEUED, JiraTicketStatus.GENERATING}:
        lifecycle.cancel(ticket)
    await db.commit()


async def retry(
    db: AsyncSession, job: GenerationJob, visible: ColumnElement[bool], user: CurrentUser
) -> None:
    ticket = await locked_ticket(db, job.ticket_id, visible)
    await db.refresh(job, with_for_update=True)
    if job.status != GenerationJobStatus.FAILED:
        raise BadRequestError(f"You cannot retry a job with the status '{job.status.value}'")
    if await open_job(db, ticket.id):
        raise BadRequestError(f"Test cases of {ticket.jira_key} are being generated already")
    lifecycle.queue_generation(ticket)
    job.status = GenerationJobStatus.QUEUED
    # The AI budget of the person who asks for it pays
    job.user_id = user.user_id
    job.progress = WAITING
    job.error_message = None
    job.completed_at = None
    await db.commit()
    await send_generation([ticket.id], user.user_id)
