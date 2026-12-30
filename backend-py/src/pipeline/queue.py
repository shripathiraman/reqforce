"""Hand tickets to the Celery worker."""

from __future__ import annotations

from collections.abc import Iterable
from uuid import UUID

from celery import Signature, Task
from fastapi import status
from fastapi.concurrency import run_in_threadpool
from kombu.exceptions import OperationalError

from src.exceptions import AppException


class QueueUnavailableError(AppException):
    def __init__(self) -> None:
        super().__init__(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "The worker queue cannot be reached, so nothing was started. Check that Redis runs.",
            "Service Unavailable",
        )


async def send(task: Task | Signature, ticket_ids: Iterable[UUID], user_id: UUID) -> None:
    """One job per ticket. Commit first, because the worker can be faster than the request."""

    def publish() -> None:
        for ticket_id in ticket_ids:
            task.apply_async((str(ticket_id), str(user_id)))

    try:
        await run_in_threadpool(publish)
    except OperationalError as error:
        raise QueueUnavailableError from error
