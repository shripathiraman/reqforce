from __future__ import annotations

import math
from datetime import UTC, datetime, time, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import String, asc, cast, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType, AuditLog
from src.audit.schemas import (
    AuditLogItem,
    AuditPaginationMeta,
    AuditStatsResponse,
    PaginatedAuditLogsResponse,
)
from src.exceptions import NotFoundError

SORT_COLUMN_MAP = {
    "createdAt": AuditLog.created_at,
    "actionType": AuditLog.action_type,
    "entityType": AuditLog.entity_type,
    "userRole": AuditLog.user_role,
}


# What the third card of each audit page counts
NOTABLE_ACTIONS: dict[AuditEntityType | None, AuditActionType] = {
    AuditEntityType.USER: AuditActionType.USER_CREATE,
    AuditEntityType.EXPORT: AuditActionType.EXPORT,
    AuditEntityType.TEMPLATE: AuditActionType.TEMPLATE_CREATE,
    AuditEntityType.SCORING_CONFIG: AuditActionType.SCORING_CONFIG_UPDATE,
}


def _to_item(row: AuditLog) -> AuditLogItem:
    return AuditLogItem(
        id=row.id,
        userId=row.user_id,
        userName=row.user_name,
        userRole=row.user_role,
        actionType=row.action_type.value if hasattr(row.action_type, "value") else str(row.action_type),
        entityType=row.entity_type.value if hasattr(row.entity_type, "value") else str(row.entity_type),
        entityId=row.entity_id,
        beforeSnapshot=row.before_snapshot,
        afterSnapshot=row.after_snapshot,
        ipAddress=row.ip_address,
        userAgent=row.user_agent,
        createdAt=row.created_at,
    )


async def log_audit_event(
    db: AsyncSession,
    *,
    user_id: UUID,
    user_name: str,
    user_role: str,
    action_type: AuditActionType,
    entity_type: AuditEntityType,
    entity_id: str | None = None,
    before_snapshot: dict[str, Any] | None = None,
    after_snapshot: dict[str, Any] | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuditLog:
    entry = AuditLog(
        user_id=user_id,
        user_name=user_name,
        user_role=user_role,
        action_type=action_type,
        entity_type=entity_type,
        entity_id=entity_id,
        before_snapshot=before_snapshot,
        after_snapshot=after_snapshot,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(entry)
    await db.commit()
    await db.refresh(entry)
    return entry


async def list_audit_logs(
    db: AsyncSession,
    *,
    page: int = 1,
    page_size: int = 20,
    user_id: str | None = None,
    user_role: str | None = None,
    action_type: AuditActionType | None = None,
    entity_type: AuditEntityType | None = None,
    entity_id: str | None = None,
    search: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    sort_by: str = "createdAt",
    sort_order: str = "DESC",
) -> PaginatedAuditLogsResponse:
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)

    filters = []
    if user_id:
        filters.append(AuditLog.user_id == UUID(user_id))
    if user_role:
        filters.append(AuditLog.user_role == user_role)
    if action_type:
        filters.append(AuditLog.action_type == action_type)
    if entity_type:
        filters.append(AuditLog.entity_type == entity_type)
    if entity_id:
        filters.append(AuditLog.entity_id == entity_id)
    if search:
        like_term = f"%{search}%"
        filters.append(
            or_(
                AuditLog.entity_id.ilike(like_term),
                cast(AuditLog.user_id, String).ilike(like_term),
                AuditLog.ip_address.ilike(like_term),
            )
        )
    if start_date:
        filters.append(AuditLog.created_at >= start_date.replace(tzinfo=None))
    if end_date:
        end = end_date.replace(tzinfo=None)
        # The pages send a day without a time, and mean all of it
        day_after = end + timedelta(days=1) if end.time() == time.min else end
        filters.append(AuditLog.created_at < day_after)

    count_stmt = select(func.count(AuditLog.id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    sort_col = SORT_COLUMN_MAP.get(sort_by, AuditLog.created_at)
    order_clause = asc(sort_col) if sort_order.upper() == "ASC" else desc(sort_col)

    stmt = select(AuditLog)
    if filters:
        stmt = stmt.where(*filters)
    stmt = stmt.order_by(order_clause).offset((page - 1) * page_size).limit(page_size)

    rows = (await db.execute(stmt)).scalars().all()
    total_pages = math.ceil(total / page_size) if total > 0 else 0

    return PaginatedAuditLogsResponse(
        data=[_to_item(r) for r in rows],
        pagination=AuditPaginationMeta(
            page=page, pageSize=page_size, total=total, totalPages=total_pages
        ),
        total=total,
        page=page,
        pageSize=page_size,
        totalPages=total_pages,
    )


async def get_audit_stats(
    db: AsyncSession, entity_type: AuditEntityType | None = None
) -> AuditStatsResponse:
    base_filter = [AuditLog.entity_type == entity_type] if entity_type else []
    today_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)

    total_stmt = select(func.count(AuditLog.id))
    if base_filter:
        total_stmt = total_stmt.where(*base_filter)
    total = int((await db.execute(total_stmt)).scalar_one() or 0)

    today_stmt = select(func.count(AuditLog.id)).where(AuditLog.created_at >= today_start)
    if base_filter:
        today_stmt = today_stmt.where(*base_filter)
    today_activity = int((await db.execute(today_stmt)).scalar_one() or 0)

    notable = NOTABLE_ACTIONS.get(entity_type, AuditActionType.CONFIG_CHANGE)
    cfg_today_stmt = select(func.count(AuditLog.id)).where(
        AuditLog.created_at >= today_start,
        AuditLog.action_type == notable,
    )
    if base_filter:
        cfg_today_stmt = cfg_today_stmt.where(*base_filter)
    config_changes_today = int((await db.execute(cfg_today_stmt)).scalar_one() or 0)

    users_stmt = select(func.count(func.distinct(AuditLog.user_id)))
    if base_filter:
        users_stmt = users_stmt.where(*base_filter)
    unique_users = int((await db.execute(users_stmt)).scalar_one() or 0)

    async def _group_counts(col):
        stmt = select(col, func.count(AuditLog.id))
        if base_filter:
            stmt = stmt.where(*base_filter)
        stmt = stmt.group_by(col)
        rows = (await db.execute(stmt)).all()
        return {
            (k.value if hasattr(k, "value") else str(k)): int(v)
            for k, v in rows
            if k is not None
        }

    by_action = await _group_counts(AuditLog.action_type)
    by_entity = await _group_counts(AuditLog.entity_type)
    by_role = await _group_counts(AuditLog.user_role)

    return AuditStatsResponse(
        totalLogs=total,
        todayActivity=today_activity,
        configChangesToday=config_changes_today,
        uniqueUsers=unique_users,
        availableActions=sorted(by_action.keys()),
        availableRoles=sorted(by_role.keys()),
        availableEntityTypes=sorted(by_entity.keys()),
        total=total,
        byActionType=by_action,
        byEntityType=by_entity,
        byUserRole=by_role,
    )


async def get_audit_log_by_id(db: AsyncSession, log_id: UUID) -> AuditLogItem:
    row = await db.get(AuditLog, log_id)
    if row is None:
        raise NotFoundError("Audit log entry not found")
    return _to_item(row)
