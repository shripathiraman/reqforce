from __future__ import annotations

import asyncio
from uuid import UUID

import structlog
from celery import Task
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from src.celery_app import celery_app
from src.config import settings
from src.exceptions import AppException
from src.pipeline.intake import sync_and_process_ticket
from src.pipeline.jira.client import jira_connection
from src.pipeline.jira.models import JiraProject
from src.pipeline.jira.polling import poll_if_due

logger = structlog.get_logger(__name__)

MAX_RETRIES = 3
RETRY_SECONDS = 60


async def _poll() -> int:
    # Each run has its own event loop, and a pooled connection belongs to the loop that opened it
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        # PostgreSQL frees the lock when this connection closes, also if the worker crashes
        async with engine.connect() as lock:
            await lock.execution_options(isolation_level="AUTOCOMMIT")
            if not await lock.scalar(select(func.pg_try_advisory_lock(func.hashtext("jira:poll")))):
                return 0
            async with AsyncSession(engine, expire_on_commit=False) as db, jira_connection() as jira:
                return await poll_if_due(db, jira)
    finally:
        await engine.dispose()


@celery_app.task(name="src.pipeline.jira.tasks.poll_jira_projects")
def poll_jira_projects() -> dict[str, int]:
    """Runs every minute. Polls Jira when the interval that an admin chose has passed."""
    synced = asyncio.run(_poll())
    logger.info("jira_poll_tick", synced=synced)
    return {"synced": synced}


async def _sync_ticket(project_id: UUID, key: str) -> None:
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    try:
        async with AsyncSession(engine, expire_on_commit=False) as db, jira_connection() as jira:
            project = await db.get(JiraProject, project_id)
            if project is None:
                return
            result = await sync_and_process_ticket(db, jira, project, key)
            logger.info("jira_ticket_synced", key=key, changed=result.synced)
            for error in result.errors:
                logger.error("jira_ticket_not_started", key=key, error=error.error)
    finally:
        await engine.dispose()


@celery_app.task(
    name="src.pipeline.jira.tasks.sync_changed_ticket", bind=True, queue="requirement-parsing"
)
def sync_changed_ticket(self: Task, project_id: str, key: str) -> None:
    """Download one ticket after Jira said that it changed. Safe to repeat."""
    try:
        asyncio.run(_sync_ticket(UUID(project_id), key))
    except AppException as error:
        if self.request.retries < MAX_RETRIES:
            wait = RETRY_SECONDS * 2**self.request.retries
            raise self.retry(countdown=wait, max_retries=MAX_RETRIES) from error
        # The next poll or Sync All fetches the ticket
        logger.error("jira_ticket_not_synced", key=key, error=error.message)
