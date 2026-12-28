from __future__ import annotations

import csv
import io
import math
from datetime import datetime

from sqlalchemy import asc, cast, desc, func, select
from sqlalchemy.dialects.postgresql import DATE
from sqlalchemy.ext.asyncio import AsyncSession

from src.platform.token_usage.models import (
    TokenUsage,
    TokenUsageActionType,
    TokenUsageProvider,
    TokenUsageStatus,
)
from src.platform.token_usage.schemas import (
    DailyCostPoint,
    PaginatedTokenUsageResponse,
    PaginationMetadata,
    TokenUsageItem,
    TokenUsageSummaryResponse,
)

SORT_MAP = {
    "createdAt": TokenUsage.created_at,
    "costEuro": TokenUsage.cost_euro,
    "latencyMs": TokenUsage.latency_ms,
    "inputTokens": TokenUsage.input_tokens,
    "outputTokens": TokenUsage.output_tokens,
}


def _to_item(r: TokenUsage) -> TokenUsageItem:
    return TokenUsageItem(
        id=r.id,
        userId=r.user_id,
        provider=r.provider.value if hasattr(r.provider, "value") else str(r.provider),
        model=r.model,
        actionType=r.action_type.value if hasattr(r.action_type, "value") else str(r.action_type),
        inputTokens=r.input_tokens,
        outputTokens=r.output_tokens,
        cachedInputTokens=r.cached_input_tokens,
        isCached=bool(r.is_cached),
        costEuro=float(r.cost_euro),
        latencyMs=r.latency_ms,
        status=r.status.value if hasattr(r.status, "value") else str(r.status),
        relatedEntityType=(
            r.related_entity_type.value
            if r.related_entity_type and hasattr(r.related_entity_type, "value")
            else r.related_entity_type
        ),
        relatedEntityId=r.related_entity_id,
        createdAt=r.created_at,
    )


def _build_filters(
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    provider: str | None = None,
    action_type: str | None = None,
    status: str | None = None,
) -> list:
    filters = []
    if start_date:
        filters.append(TokenUsage.created_at >= datetime.fromisoformat(start_date.replace("Z", "")))
    if end_date:
        filters.append(TokenUsage.created_at <= datetime.fromisoformat(end_date.replace("Z", "")))
    if provider:
        filters.append(TokenUsage.provider == TokenUsageProvider(provider))
    if action_type:
        filters.append(TokenUsage.action_type == TokenUsageActionType(action_type))
    if status:
        filters.append(TokenUsage.status == TokenUsageStatus(status))
    return filters


async def list_token_usage(
    db: AsyncSession,
    *,
    page: int = 1,
    limit: int = 10,
    start_date: str | None = None,
    end_date: str | None = None,
    provider: str | None = None,
    action_type: str | None = None,
    status: str | None = None,
    sort_by: str = "createdAt",
    sort_order: str = "DESC",
) -> PaginatedTokenUsageResponse:
    page = max(page, 1)
    limit = min(max(limit, 1), 100)
    filters = _build_filters(
        start_date=start_date,
        end_date=end_date,
        provider=provider,
        action_type=action_type,
        status=status,
    )

    count_stmt = select(func.count(TokenUsage.id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    col = SORT_MAP.get(sort_by, TokenUsage.created_at)
    order = asc(col) if sort_order.upper() == "ASC" else desc(col)

    stmt = select(TokenUsage)
    if filters:
        stmt = stmt.where(*filters)
    stmt = stmt.order_by(order).offset((page - 1) * limit).limit(limit)

    rows = (await db.execute(stmt)).scalars().all()
    total_pages = math.ceil(total / limit) if total > 0 else 0
    return PaginatedTokenUsageResponse(
        data=[_to_item(r) for r in rows],
        pagination=PaginationMetadata(
            page=page, limit=limit, total=total, totalPages=total_pages
        ),
        total=total,
        page=page,
        limit=limit,
        totalPages=total_pages,
    )


async def get_token_usage_summary(
    db: AsyncSession,
    *,
    start_date: str | None = None,
    end_date: str | None = None,
) -> TokenUsageSummaryResponse:
    filters = _build_filters(start_date=start_date, end_date=end_date)

    agg_stmt = select(
        func.coalesce(func.sum(TokenUsage.cost_euro), 0),
        func.coalesce(func.sum(TokenUsage.input_tokens), 0),
        func.coalesce(func.sum(TokenUsage.output_tokens), 0),
        func.count(TokenUsage.id),
        func.coalesce(func.avg(TokenUsage.latency_ms), 0),
        func.coalesce(func.sum(TokenUsage.cached_input_tokens), 0),
    )
    if filters:
        agg_stmt = agg_stmt.where(*filters)
    cost_sum, in_sum, out_sum, calls, avg_lat, saved_sum = (await db.execute(agg_stmt)).one()

    action_stmt = select(
        TokenUsage.action_type,
        func.coalesce(func.sum(TokenUsage.cost_euro), 0),
        func.coalesce(func.sum(TokenUsage.input_tokens + TokenUsage.output_tokens), 0),
        func.count(TokenUsage.id),
    )
    if filters:
        action_stmt = action_stmt.where(*filters)
    action_rows = (await db.execute(action_stmt.group_by(TokenUsage.action_type))).all()

    provider_stmt = select(
        TokenUsage.provider,
        func.coalesce(func.sum(TokenUsage.cost_euro), 0),
        func.coalesce(func.sum(TokenUsage.input_tokens + TokenUsage.output_tokens), 0),
        func.count(TokenUsage.id),
    )
    if filters:
        provider_stmt = provider_stmt.where(*filters)
    provider_rows = (await db.execute(provider_stmt.group_by(TokenUsage.provider))).all()

    day_expr = cast(TokenUsage.created_at, DATE)
    trend_stmt = select(
        day_expr,
        func.coalesce(func.sum(TokenUsage.cost_euro), 0),
        func.coalesce(func.sum(TokenUsage.input_tokens), 0),
        func.coalesce(func.sum(TokenUsage.output_tokens), 0),
        func.count(TokenUsage.id),
    )
    if filters:
        trend_stmt = trend_stmt.where(*filters)
    trend_rows = (await db.execute(trend_stmt.group_by(day_expr).order_by(day_expr))).all()

    total_cost = float(cost_sum or 0)
    total_in = int(in_sum or 0)
    total_out = int(out_sum or 0)
    total_tokens = total_in + total_out
    total_saved = int(saved_sum or 0)
    cache_hit_rate = round((total_saved / total_tokens) * 100, 1) if total_tokens > 0 else 0.0
    daily_points = [
        DailyCostPoint(
            date=str(day),
            cost=float(c),
            costEuro=float(c),
            totalTokens=int(i) + int(o),
            inputTokens=int(i),
            outputTokens=int(o),
            calls=int(cnt),
        )
        for day, c, i, o, cnt in trend_rows
    ]

    return TokenUsageSummaryResponse(
        totalCost=total_cost,
        totalTokens=total_tokens,
        avgLatencyMs=round(float(avg_lat or 0), 1),
        totalTokensSaved=total_saved,
        cacheHitRate=cache_hit_rate,
        totalCostEuro=total_cost,
        totalInputTokens=total_in,
        totalOutputTokens=total_out,
        totalCalls=int(calls or 0),
        byActionType={
            (k.value if hasattr(k, "value") else str(k)): {
                "cost": float(c),
                "totalTokens": int(t),
                "calls": int(cnt),
            }
            for k, c, t, cnt in action_rows
        },
        byProvider={
            (k.value if hasattr(k, "value") else str(k)): {
                "cost": float(c),
                "totalTokens": int(t),
                "calls": int(cnt),
            }
            for k, c, t, cnt in provider_rows
        },
        dailyCost=daily_points,
        dailyTrend=daily_points,
    )


async def export_token_usage_csv(
    db: AsyncSession,
    *,
    start_date: str | None = None,
    end_date: str | None = None,
    provider: str | None = None,
    action_type: str | None = None,
    status: str | None = None,
) -> str:
    filters = _build_filters(
        start_date=start_date,
        end_date=end_date,
        provider=provider,
        action_type=action_type,
        status=status,
    )
    stmt = select(TokenUsage)
    if filters:
        stmt = stmt.where(*filters)
    rows = (await db.execute(stmt.order_by(TokenUsage.created_at.desc()))).scalars().all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "ID",
            "User ID",
            "Provider",
            "Model",
            "Action Type",
            "Input Tokens",
            "Output Tokens",
            "Cached Tokens",
            "Cost (EUR)",
            "Latency (ms)",
            "Status",
            "Created At",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                str(r.id),
                str(r.user_id),
                r.provider.value if hasattr(r.provider, "value") else str(r.provider),
                r.model,
                r.action_type.value if hasattr(r.action_type, "value") else str(r.action_type),
                r.input_tokens,
                r.output_tokens,
                r.cached_input_tokens,
                float(r.cost_euro),
                r.latency_ms,
                r.status.value if hasattr(r.status, "value") else str(r.status),
                r.created_at.isoformat() if r.created_at else "",
            ]
        )
    return buf.getvalue()
