from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from uuid import UUID

from celery import Task

from src.celery_app import celery_app
from src.pipeline.generator.generation import generate_tests as generate
from src.pipeline.processing import process, rescore
from src.pipeline.worker import Worker, open_worker

BUSY_RETRY_SECONDS = 30
MAX_BUSY_RETRIES = 10
# A day of waiting for a rate limit. Failed tries end earlier, because the ticket counts them.
MAX_RETRIES = 288

# Returns the seconds until the next try, or None when there is nothing left to do
Job = Callable[[Worker, UUID, UUID, str | None], Awaitable[int | None]]


async def _alone(job: Job, ticket_id: UUID, user_id: UUID, task: Task) -> int | None:
    async with open_worker() as worker, worker.only_one_on(ticket_id) as free:
        if free:
            return await job(worker, ticket_id, user_id, task.request.id)
    return BUSY_RETRY_SECONDS if task.request.retries < MAX_BUSY_RETRIES else None


def _run(task: Task, job: Job, ticket_id: str, user_id: str) -> None:
    wait = asyncio.run(_alone(job, UUID(ticket_id), UUID(user_id), task))
    if wait is not None and task.request.retries < MAX_RETRIES:
        raise task.retry(countdown=wait, max_retries=MAX_RETRIES)


@celery_app.task(name="src.pipeline.tasks.process_ticket", bind=True, queue="requirement-parsing")
def process_ticket(self: Task, ticket_id: str, user_id: str) -> None:
    """Parse, score and route one ticket. Goes on where an earlier job stopped."""
    _run(self, process, ticket_id, user_id)


@celery_app.task(name="src.pipeline.tasks.rescore_ticket", bind=True, queue="requirement-scoring")
def rescore_ticket(self: Task, ticket_id: str, user_id: str) -> None:
    """Score one ticket again."""
    _run(self, rescore, ticket_id, user_id)


@celery_app.task(name="src.pipeline.tasks.generate_tests", bind=True, queue="generation")
def generate_tests(self: Task, ticket_id: str, user_id: str) -> None:
    """Write the test cases of one ticket."""
    _run(self, generate, ticket_id, user_id)
