from __future__ import annotations

import math
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import NotFoundError
from src.platform.notifications.models import Notification
from src.platform.notifications.schemas import (
    MarkAllReadResponse,
    NotificationResponse,
    NotificationsPaginationMeta,
    PaginatedNotificationsResponse,
    UnreadCountResponse,
)


def _to_response(n: Notification) -> NotificationResponse:
    return NotificationResponse(
        id=n.id,
        userId=n.user_id,
        type=n.type.value if hasattr(n.type, "value") else str(n.type),
        title=n.title,
        message=n.message,
        metadata=n.metadata_,
        isRead=bool(n.is_read),
        createdAt=n.created_at,
        readAt=n.read_at,
    )


async def list_notifications(
    db: AsyncSession, user_id: UUID, page: int = 1, page_size: int = 20
) -> PaginatedNotificationsResponse:
    page = max(page, 1)
    page_size = min(max(page_size, 1), 100)

    total = int(
        (
            await db.execute(
                select(func.count(Notification.id)).where(Notification.user_id == user_id)
            )
        ).scalar_one()
        or 0
    )
    rows = (
        (
            await db.execute(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        )
        .scalars()
        .all()
    )
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    return PaginatedNotificationsResponse(
        data=[_to_response(r) for r in rows],
        pagination=NotificationsPaginationMeta(
            page=page,
            pageSize=page_size,
            limit=page_size,
            total=total,
            totalPages=total_pages,
        ),
        total=total,
        page=page,
        pageSize=page_size,
        totalPages=total_pages,
    )


async def mark_notification_read(
    db: AsyncSession, notification_id: UUID, user_id: UUID
) -> NotificationResponse:
    row = (
        await db.execute(
            select(Notification).where(
                Notification.id == notification_id, Notification.user_id == user_id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Notification not found")
    row.is_read = True
    row.read_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(row)
    return _to_response(row)


async def mark_all_notifications_read(
    db: AsyncSession, user_id: UUID
) -> MarkAllReadResponse:
    result = await db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.is_read.is_(False))
        .values(is_read=True, read_at=datetime.now(UTC))
    )
    await db.commit()
    return MarkAllReadResponse(updated=int(result.rowcount or 0))


async def get_unread_count(db: AsyncSession, user_id: UUID) -> UnreadCountResponse:
    count = int(
        (
            await db.execute(
                select(func.count(Notification.id)).where(
                    Notification.user_id == user_id, Notification.is_read.is_(False)
                )
            )
        ).scalar_one()
        or 0
    )
    return UnreadCountResponse(count=count)
