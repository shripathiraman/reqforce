from __future__ import annotations

from celery import Celery
from celery.schedules import crontab

from src.config import settings

celery_app = Celery(
    "reqforge",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=[
        "src.pipeline.jira.tasks",
        "src.pipeline.tasks",
        "src.workspace.hitl.tasks",
    ],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    # Results are saved in PostgreSQL. Nothing reads them from Redis.
    task_ignore_result=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    # Separate queues mirroring the 4 NestJS BullMQ workers
    task_queues={
        "requirement-parsing": {"exchange": "requirement-parsing"},
        "requirement-scoring": {"exchange": "requirement-scoring"},
        "generation": {"exchange": "generation"},
        "evaluation": {"exchange": "evaluation"},
    },
    task_default_queue="generation",
    # Periodic jobs mirroring the 2 NestJS @Cron jobs
    beat_schedule={
        # The task itself decides whether a poll is due
        "jira-poller-every-minute": {
            "task": "src.pipeline.jira.tasks.poll_jira_projects",
            "schedule": crontab(),
            "options": {"expires": 50},
        },
        "hitl-expiry-hourly": {
            "task": "src.workspace.hitl.tasks.expire_stale_hitl_reviews",
            "schedule": crontab(minute=0),
        },
    },
)
