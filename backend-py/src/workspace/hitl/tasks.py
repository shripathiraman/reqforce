from __future__ import annotations

import asyncio

import structlog

from src.celery_app import celery_app
from src.pipeline.worker import open_worker
from src.workspace.hitl.reviews import expire_overdue_reviews

logger = structlog.get_logger(__name__)


async def _expire() -> int:
    async with open_worker() as worker, worker.sessions() as db:
        return await expire_overdue_reviews(db)


@celery_app.task(name="src.workspace.hitl.tasks.expire_stale_hitl_reviews")
def expire_stale_hitl_reviews() -> dict[str, int]:
    """Runs every hour. Ends the reviews that nobody decided in time."""
    expired = asyncio.run(_expire())
    logger.info("hitl_expiry_tick", expired=expired)
    return {"expired": expired}
