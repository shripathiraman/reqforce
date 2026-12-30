"""When polling runs, and what happened the last time. Kept in `app_configs`."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.service import log_audit_event
from src.exceptions import AppException
from src.identity.security import CurrentUser
from src.pipeline.jira.models import JiraProject
from src.pipeline.jira.schemas import PollingInterval, PollingResponse, SyncError
from src.pipeline.jira.sync import sync_projects
from src.platform.settings.models import AppConfig

SETTINGS_KEY = "jira_polling"
STATE_KEY = "jira_polling_state"
DEFAULT_INTERVAL: PollingInterval = 15


async def _read(db: AsyncSession, key: str) -> dict[str, Any]:
    value = (
        await db.execute(select(AppConfig.value).where(AppConfig.key == key))
    ).scalar_one_or_none()
    return value or {}


async def _write(
    db: AsyncSession, key: str, value: dict[str, Any], updated_by: str | None = None
) -> None:
    new = insert(AppConfig).values(key=key, value=value, updated_by=updated_by)
    await db.execute(
        new.on_conflict_do_update(
            index_elements=[AppConfig.key],
            set_={
                AppConfig.value: value,
                AppConfig.updated_by: updated_by,
                AppConfig.updated_at: func.now(),
            },
        )
    )


async def get_polling(db: AsyncSession) -> PollingResponse:
    saved, state = await _read(db, SETTINGS_KEY), await _read(db, STATE_KEY)
    return PollingResponse(
        intervalMinutes=saved.get("intervalMinutes", DEFAULT_INTERVAL),
        lastRunAt=state.get("lastRunAt"),
        errors=state.get("errors", []),
    )


async def set_polling_interval(
    db: AsyncSession, minutes: PollingInterval, user: CurrentUser
) -> PollingResponse:
    before = await get_polling(db)
    await _write(db, SETTINGS_KEY, {"intervalMinutes": minutes}, user.sub)
    # Commits both
    await log_audit_event(
        db,
        user_id=user.user_id,
        user_name=user.name,
        user_role=user.role,
        action_type=AuditActionType.CONFIG_CHANGE,
        entity_type=AuditEntityType.SETTINGS,
        entity_id=SETTINGS_KEY,
        before_snapshot={"intervalMinutes": before.intervalMinutes},
        after_snapshot={"intervalMinutes": minutes},
    )
    return await get_polling(db)


async def poll_if_due(db: AsyncSession, jira: httpx.AsyncClient) -> int:
    """Sync the projects that have polling on, if the interval has passed."""
    polling = await get_polling(db)
    now = datetime.now(UTC)
    if polling.intervalMinutes == 0:
        return 0
    # The scheduler can tick a few seconds early
    interval = timedelta(minutes=polling.intervalMinutes, seconds=-10)
    if polling.lastRunAt and now - polling.lastRunAt < interval:
        return 0

    projects = (
        (await db.execute(select(JiraProject).where(JiraProject.polling_enabled))).scalars().all()
    )
    if not projects:
        return 0
    # Saved first, so that a poll that takes longer than a minute is not started twice
    state = {"lastRunAt": now.isoformat(), "errors": []}
    await _write(db, STATE_KEY, state)
    await db.commit()
    synced = 0
    try:
        result = await sync_projects(db, jira, projects, only_updated=True)
        synced, errors = result.synced, result.errors
    except AppException as exc:
        errors = [SyncError(projectKey=p.project_key, error=exc.message) for p in projects]
    await _write(db, STATE_KEY, {**state, "errors": [e.model_dump() for e in errors]})
    await db.commit()
    return synced
