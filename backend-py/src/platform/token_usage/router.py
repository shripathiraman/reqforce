from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, require_roles
from src.platform.token_usage.schemas import (
    PaginatedTokenUsageResponse,
    TokenUsageSummaryResponse,
)
from src.platform.token_usage.service import (
    export_token_usage_csv,
    get_token_usage_summary,
    list_token_usage,
)

router = APIRouter(prefix="/token-usage", tags=["token-usage"])


@router.get("", response_model=PaginatedTokenUsageResponse)
async def get_token_usage(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    startDate: str | None = Query(default=None),
    endDate: str | None = Query(default=None),
    provider: str | None = Query(default=None),
    actionType: str | None = Query(default=None),
    status: str | None = Query(default=None),
    sortBy: str = Query(default="createdAt"),
    sortOrder: str = Query(default="DESC"),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> PaginatedTokenUsageResponse:
    return await list_token_usage(
        db,
        page=page,
        limit=limit,
        start_date=startDate,
        end_date=endDate,
        provider=provider,
        action_type=actionType,
        status=status,
        sort_by=sortBy,
        sort_order=sortOrder,
    )


@router.get("/summary", response_model=TokenUsageSummaryResponse)
async def read_token_usage_summary(
    startDate: str | None = Query(default=None),
    endDate: str | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> TokenUsageSummaryResponse:
    return await get_token_usage_summary(db, start_date=startDate, end_date=endDate)


@router.get("/export")
async def export_usage(
    startDate: str | None = Query(default=None),
    endDate: str | None = Query(default=None),
    provider: str | None = Query(default=None),
    actionType: str | None = Query(default=None),
    status: str | None = Query(default=None),
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    csv_data = await export_token_usage_csv(
        db,
        start_date=startDate,
        end_date=endDate,
        provider=provider,
        action_type=actionType,
        status=status,
    )
    filename = f"token-usage-{datetime.now(UTC).strftime('%Y-%m-%d')}.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
