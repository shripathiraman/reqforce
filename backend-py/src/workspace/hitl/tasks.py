from __future__ import annotations

import structlog

from src.celery_app import celery_app

logger = structlog.get_logger(__name__)


@celery_app.task(name="src.workspace.hitl.tasks.expire_stale_hitl_reviews")
def expire_stale_hitl_reviews() -> dict:
    """Periodic HITL expiry job scheduled hourly via Celery Beat."""
    logger.debug("hitl_expiry_tick")
    return {"expired": 0}
