from __future__ import annotations

import structlog

from src.celery_app import celery_app

logger = structlog.get_logger(__name__)


@celery_app.task(name="src.pipeline.jira.tasks.poll_jira_projects")
def poll_jira_projects() -> dict:
    """Periodic Jira poller scheduled via Celery Beat every 2 minutes."""
    logger.debug("jira_poller_tick", status="skipped_no_live_jira_configured")
    return {"synced": 0, "skipped": True}
