from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, get_current_user
from src.platform.notifications.schemas import (
    MarkAllReadResponse,
    NotificationResponse,
    PaginatedNotificationsResponse,
    UnreadCountResponse,
)
from src.platform.notifications.service import (
    get_unread_count,
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=PaginatedNotificationsResponse)
async def get_notifications(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedNotificationsResponse:
    return await list_notifications(db, current_user.user_id, page=page, page_size=pageSize)


@router.get("/unread-count", response_model=UnreadCountResponse)
async def read_unread_count(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UnreadCountResponse:
    return await get_unread_count(db, current_user.user_id)


@router.post("/mark-all-read", response_model=MarkAllReadResponse)
async def post_mark_all_read(
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MarkAllReadResponse:
    return await mark_all_notifications_read(db, current_user.user_id)


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def patch_mark_read(
    notification_id: UUID,
    current_user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationResponse:
    return await mark_notification_read(db, notification_id, current_user.user_id)
