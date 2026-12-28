from __future__ import annotations

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.schemas import AuditLogItem, AuditStatsResponse, PaginatedAuditLogsResponse
from src.audit.service import get_audit_log_by_id, get_audit_stats, list_audit_logs
from src.database import get_db
from src.identity.security import CurrentUser, require_roles

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/logs", response_model=PaginatedAuditLogsResponse)
async def get_logs(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    userId: str | None = Query(default=None),
    userRole: str | None = Query(default=None),
    actionType: AuditActionType | None = Query(default=None),
    entityType: AuditEntityType | None = Query(default=None),
    entityId: str | None = Query(default=None),
    search: str | None = Query(default=None),
    startDate: datetime | None = Query(default=None),
    endDate: datetime | None = Query(default=None),
    sortBy: str = Query(default="createdAt"),
    sortOrder: str = Query(default="DESC"),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> PaginatedAuditLogsResponse:
    return await list_audit_logs(
        db,
        page=page,
        page_size=pageSize,
        user_id=userId,
        user_role=userRole,
        action_type=actionType,
        entity_type=entityType,
        entity_id=entityId,
        search=search,
        start_date=startDate,
        end_date=endDate,
        sort_by=sortBy,
        sort_order=sortOrder,
    )


@router.get("/logs/stats", response_model=AuditStatsResponse)
async def get_stats(
    entityType: AuditEntityType | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> AuditStatsResponse:
    return await get_audit_stats(db, entity_type=entityType)


@router.get("/logs/{log_id}", response_model=AuditLogItem)
async def get_log_by_id(
    log_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> AuditLogItem:
    return await get_audit_log_by_id(db, log_id)
