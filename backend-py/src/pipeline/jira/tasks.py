from __future__ import annotations

import asyncio

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from src.celery_app import celery_app
from src.config import settings
from src.pipeline.jira.client import jira_connection
from src.pipeline.jira.polling import poll_if_due

logger = structlog.get_logger(__name__)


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
