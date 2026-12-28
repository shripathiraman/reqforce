from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AuditLogItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

    id: UUID
    user_id: UUID = Field(alias="userId")
    user_name: str = Field(alias="userName")
    user_role: str = Field(alias="userRole")
    action_type: str = Field(alias="actionType")
    entity_type: str = Field(alias="entityType")
    entity_id: str | None = Field(default=None, alias="entityId")
    before_snapshot: dict[str, Any] | None = Field(default=None, alias="beforeSnapshot")
    after_snapshot: dict[str, Any] | None = Field(default=None, alias="afterSnapshot")
    ip_address: str | None = Field(default=None, alias="ipAddress")
    user_agent: str | None = Field(default=None, alias="userAgent")
    created_at: datetime = Field(alias="createdAt")


class AuditPaginationMeta(BaseModel):
    page: int
    pageSize: int
    total: int
    totalPages: int


class PaginatedAuditLogsResponse(BaseModel):
    data: list[AuditLogItem]
    pagination: AuditPaginationMeta
    total: int
    page: int
    pageSize: int
    totalPages: int


class AuditStatsResponse(BaseModel):
    totalLogs: int
    todayActivity: int
    configChangesToday: int
    uniqueUsers: int
    availableActions: list[str]
    availableRoles: list[str]
    availableEntityTypes: list[str]
    total: int
    byActionType: dict[str, int]
    byEntityType: dict[str, int]
    byUserRole: dict[str, int]
