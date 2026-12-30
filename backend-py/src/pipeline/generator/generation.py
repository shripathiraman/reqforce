"""One generation job in the worker. The rules are in docs/specs/test-generation.md."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

import structlog
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import AppException
from src.pipeline.evaluation.service import evaluate_test_cases
from src.pipeline.generator import service
from src.pipeline.generator.jobs import WAITING, close_job, open_job
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.generator.schemas import JobOptions, JobProgress
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus
from src.pipeline.steps import (
    MAX_TRIES,
    RATE_LIMIT_WAIT_SECONDS,
    UNEXPECTED,
    Actor,
    find_actor,
    lock_ticket,
    notify,
    rate_limit_text,
    wait_after,
)
from src.pipeline.worker import Worker
from src.platform.llm.errors import (
    LlmBudgetExceededError,
    LlmNotConfiguredError,
    LlmUnavailableError,
)
from src.platform.llm.service import LlmCall
from src.platform.notifications.models import NotificationType
from src.platform.token_usage.models import TokenUsageActionType, TokenUsageRelatedEntityType

logger = structlog.get_logger(__name__)

RUNNABLE = {JiraTicketStatus.GENERATION_QUEUED, JiraTicketStatus.GENERATING}


async def generate_tests(
    worker: Worker, ticket_id: UUID, _user_id: UUID, celery_id: str | None
) -> int | None:
    """Work on the ticket's open job. Returns the seconds until the next try, if there is one."""
    async with worker.sessions() as db:
        ticket = await lock_ticket(db, ticket_id)
        job = await open_job(db, ticket_id)
        actor = await find_actor(db, job.user_id) if job else None
        if job is None or actor is None:
            return None
        if ticket.status not in RUNNABLE:
            await close_job(db, ticket_id)
            await db.commit()
            return None
        ticket.status = JiraTicketStatus.GENERATING
        ticket.last_error = None
        job.status = GenerationJobStatus.PROCESSING
        job.progress = _json(JobProgress(stage="generating", progress=40))
        job.error_message = None
        job.started_at = datetime.now(UTC)
        existing = await service.current_test_cases(db, ticket_id)
        await db.commit()

    try:
        await _generate(worker, ticket, job, existing, actor, celery_id)
        return None
    except (LlmNotConfiguredError, LlmBudgetExceededError) as error:
        await _pause(worker, job, error.message)
        return None
    except LlmUnavailableError as error:
        if error.rate_limited:
            alive = await _pause(worker, job, rate_limit_text(error.message))
            return RATE_LIMIT_WAIT_SECONDS if alive else None
        reason = error.message
    except AppException as error:
        reason = error.message
    except Exception:
        # The last stop before Celery. Without a record, the job would look busy forever.
        logger.exception("generation_failed", ticket_id=str(ticket_id))
        reason = UNEXPECTED
    return await _record_failure(worker, job, actor, reason)


async def _generate(
    worker: Worker,
    ticket: JiraTicket,
    job: GenerationJob,
    existing: list[service.TestCase],
    actor: Actor,
    celery_id: str | None,
) -> None:
    options = JobOptions.model_validate(job.options or {})
    call = LlmCall(
        user_id=actor.id,
        role=actor.role,
        workflow=service.GENERATOR.workflow,
        action=TokenUsageActionType.GENERATION,
        entity_type=TokenUsageRelatedEntityType.TICKET,
        entity_id=ticket.id,
    )
    cases, result, source = await service.generate(
        worker.llm, call, ticket, options, existing, celery_id
    )
    async with worker.sessions() as db:
        latest = await _still_running(db, job)
        if latest is None:
            return
        current, current_job = latest
        ids = await service.save(db, current, current_job, options, cases, result)
        progress = service.summarise(ticket, cases, result, source)
        current.status = JiraTicketStatus.GENERATED
        current_job.status = GenerationJobStatus.COMPLETED
        current_job.completed_at = datetime.now(UTC)
        current_job.progress = _json(progress)
        text = f"{len(cases)} new test case{'s' * (len(cases) != 1)} wait for your approval."
        coverage = progress.coverage_summary
        # A single replacement or addition says nothing about the whole set
        if coverage and coverage.uncovered and not (options.replaces or options.missing_only):
            total = len(coverage.uncovered) + len(coverage.acceptance_criteria_mapping)
            text += (
                f" No test case covers {len(coverage.uncovered)} of {total} acceptance criteria."
            )
        notify(db, actor, current, NotificationType.APPROVAL_NEEDED, "Test cases ready", text)
        await db.commit()
    await _evaluate(worker, ids, actor)


async def _evaluate(worker: Worker, ids: list[UUID], actor: Actor) -> None:
    async with worker.sessions() as db:
        try:
            await evaluate_test_cases(db, ids, "full", actor.id)
        except Exception:
            # The test cases are saved and paid for. A missing score must not undo that.
            logger.exception("evaluation_failed", test_case_ids=[str(id_) for id_ in ids])


def _json(progress: JobProgress) -> dict[str, object]:
    return progress.model_dump(mode="json", by_alias=True, exclude_none=True)


async def _still_running(
    db: AsyncSession, job: GenerationJob
) -> tuple[JiraTicket, GenerationJob] | None:
    """The locked ticket and job. None if someone cancelled one of them in the meantime."""
    ticket = await lock_ticket(db, job.ticket_id)
    current = await open_job(db, job.ticket_id)
    if current is None or current.id != job.id:
        return None
    if ticket.status != JiraTicketStatus.GENERATING:
        await close_job(db, job.ticket_id)
        await db.commit()
        return None
    return ticket, current


async def _pause(worker: Worker, job: GenerationJob, reason: str) -> bool:
    """No key, no budget or a rate limit: not a failed try. False if the job was cancelled."""
    async with worker.sessions() as db:
        latest = await _still_running(db, job)
        if latest is None:
            return False
        ticket, current = latest
        _back_to_queue(ticket, current, reason)
        await db.commit()
    return True


def _back_to_queue(ticket: JiraTicket, job: GenerationJob, reason: str) -> None:
    ticket.status = JiraTicketStatus.GENERATION_QUEUED
    ticket.last_error = reason
    job.status = GenerationJobStatus.QUEUED
    job.progress = WAITING
    job.error_message = reason


async def _record_failure(
    worker: Worker, job: GenerationJob, actor: Actor, reason: str
) -> int | None:
    async with worker.sessions() as db:
        latest = await _still_running(db, job)
        if latest is None:
            return None
        ticket, current = latest
        _back_to_queue(ticket, current, reason)
        current.retry_count += 1
        # "Retry" on the queue page gives a job 3 more tries, so the count goes on
        tries = (current.retry_count - 1) % MAX_TRIES + 1
        if tries == MAX_TRIES:
            ticket.status = JiraTicketStatus.NEEDS_FIX
            current.status = GenerationJobStatus.FAILED
            current.completed_at = datetime.now(UTC)
            current.progress = _json(JobProgress(stage="failed", progress=0))
            notify(
                db,
                actor,
                ticket,
                NotificationType.GENERATION_FAILED,
                "Test case generation failed",
                f"Tried {tries} times. {reason}",
            )
        await db.commit()
    return wait_after(tries)
