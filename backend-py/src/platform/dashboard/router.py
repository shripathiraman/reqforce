from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, get_current_user
from src.platform.dashboard.service import (
    get_activity,
    get_dashboard_metrics,
    get_export_status,
    get_generation_stats,
    get_queue_health,
    get_recent_test_cases,
    get_summary,
    get_test_case_stats,
    get_ticket_stats,
    get_token_usage_trend,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
async def dashboard_metrics(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_dashboard_metrics(db)


@router.get("/summary")
async def dashboard_summary(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_summary(db)


@router.get("/activity")
async def dashboard_activity(
    limit: int = Query(default=20, ge=1, le=100),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    return await get_activity(db, limit=limit)


@router.get("/queue-health")
async def dashboard_queue_health(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_queue_health(db)


@router.get("/recent-test-cases")
async def dashboard_recent_test_cases(
    limit: int = Query(default=10, ge=1, le=50),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    return await get_recent_test_cases(db, limit=limit)


@router.get("/export-status")
async def dashboard_export_status(
    limit: int = Query(default=10, ge=1, le=50),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_export_status(db, limit=limit)


@router.get("/token-usage-trend")
async def dashboard_token_usage_trend(
    days: int = Query(default=30, ge=1, le=365),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    return await get_token_usage_trend(db, days=days)


@router.get("/test-cases")
async def dashboard_test_cases(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_test_case_stats(db)


@router.get("/generation")
async def dashboard_generation(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_generation_stats(db)


@router.get("/tickets")
async def dashboard_tickets(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_ticket_stats(db)
