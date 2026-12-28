from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel


class NotificationResponse(BaseModel):
    id: UUID
    userId: UUID
    type: str
    title: str
    message: str
    metadata: dict[str, Any] | None = None
    isRead: bool
    createdAt: datetime
    readAt: datetime | None = None


class PaginatedNotificationsResponse(BaseModel):
    data: list[NotificationResponse]
    total: int
    page: int
    pageSize: int
    totalPages: int


class MarkAllReadResponse(BaseModel):
    updated: int


class UnreadCountResponse(BaseModel):
    count: int
