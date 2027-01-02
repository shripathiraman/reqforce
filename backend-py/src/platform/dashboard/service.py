from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import DATE
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditLog
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.jira.models import JiraTicket
from src.platform.settings.service import get_budget_settings
from src.platform.token_usage.models import TokenUsage
from src.workspace.export.models import ExportJob
from src.workspace.test_cases.models import TestCase


async def _group_count(db: AsyncSession, col) -> dict[str, int]:
    rows = (await db.execute(select(col, func.count()).group_by(col))).all()
    return {(k.value if hasattr(k, "value") else str(k)): int(v) for k, v in rows if k is not None}


async def _get_budget_stats(db: AsyncSession) -> dict[str, Any]:
    cfg = await get_budget_settings(db)
    monthly_limit = float(cfg.get("monthlyBudgetEur", cfg.get("monthlyBudgetEuro", 25.0)))
    alert_threshold = int(cfg.get("alertThresholdPercent", 80))

    now = datetime.now(UTC)
    month_start = datetime(now.year, now.month, 1)
    spent_raw = (
        await db.execute(
            select(func.coalesce(func.sum(TokenUsage.cost_euro), 0)).where(
                TokenUsage.created_at >= month_start
            )
        )
    ).scalar_one()
    spent = float(spent_raw or 0)
    pct = round((spent / monthly_limit) * 100, 2) if monthly_limit > 0 else 0.0
    return {
        "spent": spent,
        "monthlyLimit": monthly_limit,
        "monthlyBudget": monthly_limit,
        "monthlyUsed": spent,
        "percentage": pct,
        "usagePercentage": pct,
        "alertThreshold": alert_threshold,
        "currency": "EUR",
    }


async def get_test_case_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(TestCase.id)))).scalar_one() or 0)
    by_status = await _group_count(db, TestCase.status)
    by_type = await _group_count(db, TestCase.type)
    by_priority = await _group_count(db, TestCase.priority)
    return {
        "total": total,
        "pendingReview": by_status.get("pending_review", 0),
        "approved": by_status.get("approved", 0),
        "rejected": by_status.get("rejected", 0),
        "byStatus": by_status,
        "byType": by_type,
        "byPriority": by_priority,
    }


async def get_generation_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(GenerationJob.id)))).scalar_one() or 0)
    by_status = await _group_count(db, GenerationJob.status)
    return {
        "total": total,
        "queued": by_status.get("queued", 0),
        "processing": by_status.get("processing", 0),
        "completed": by_status.get("completed", 0),
        "failed": by_status.get("failed", 0),
        "cancelled": by_status.get("cancelled", 0),
        "byStatus": by_status,
    }


async def get_ticket_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(JiraTicket.id)))).scalar_one() or 0)
    by_status = await _group_count(db, JiraTicket.status)
    return {"total": total, "byStatus": by_status}


async def get_dashboard_metrics(db: AsyncSession) -> dict[str, Any]:
    budget = await _get_budget_stats(db)
    now = datetime.now(UTC)
    month_start = datetime(now.year, now.month, 1)
    agg = (
        await db.execute(
            select(
                func.coalesce(func.sum(TokenUsage.cost_euro), 0),
                func.coalesce(func.sum(TokenUsage.input_tokens), 0),
                func.coalesce(func.sum(TokenUsage.output_tokens), 0),
                func.count(TokenUsage.id),
            ).where(TokenUsage.created_at >= month_start)
        )
    ).one()
    return {
        "testCases": await get_test_case_stats(db),
        "generation": await get_generation_stats(db),
        "tickets": await get_ticket_stats(db),
        "budget": budget,
        "tokenUsage": {
            "totalCost": float(agg[0] or 0),
            "totalInputTokens": int(agg[1] or 0),
            "totalOutputTokens": int(agg[2] or 0),
            "totalTokens": int((agg[1] or 0) + (agg[2] or 0)),
            "totalCalls": int(agg[3] or 0),
        },
        "lastUpdated": datetime.now(UTC).isoformat(),
    }


async def get_summary(db: AsyncSession) -> dict[str, Any]:
    now = datetime.now(UTC).replace(tzinfo=None)
    week_start = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )

    total_tickets = int((await db.execute(select(func.count(JiraTicket.id)))).scalar_one() or 0)
    tickets_this_week = int(
        (
            await db.execute(
                select(func.count(JiraTicket.id)).where(JiraTicket.created_at >= week_start)
            )
        ).scalar_one()
        or 0
    )
    tc_stats = await get_test_case_stats(db)
    gen_stats = await get_generation_stats(db)
    budget = await _get_budget_stats(db)

    approved = tc_stats["approved"]
    rejected = tc_stats["rejected"]
    reviewed = approved + rejected
    pct_approved = round((approved / reviewed) * 100, 2) if reviewed > 0 else 0.0

    return {
        "ticketsFetched": {"total": total_tickets, "thisWeek": tickets_this_week},
        "testCasesGenerated": {
            "total": tc_stats["total"],
            "pendingReview": tc_stats["pendingReview"],
        },
        "approvalRate": {
            "approved": approved,
            "rejected": rejected,
            "percentApproved": pct_approved,
        },
        "budget": budget,
        "budgetUsage": {
            "spent": budget["spent"],
            "limit": budget["monthlyLimit"],
            "percentUsed": budget["percentage"],
            "currency": budget["currency"],
        },
        "pipeline": {
            "queued": gen_stats["queued"],
            "processing": gen_stats["processing"],
            "completed": gen_stats["completed"],
            "failed": gen_stats["failed"],
        },
        # Legacy aliases kept for compatibility
        "totalTickets": total_tickets,
        "totalTestCases": tc_stats["total"],
        "totalGenerationJobs": gen_stats["total"],
    }


async def get_activity(db: AsyncSession, limit: int = 20) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(max(limit, 1), 100))
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(r.id),
            "userId": str(r.user_id),
            "userName": r.user_name,
            "userRole": r.user_role,
            "action": r.action_type.value if hasattr(r.action_type, "value") else str(r.action_type),
            "actionType": r.action_type.value if hasattr(r.action_type, "value") else str(r.action_type),
            "entityType": r.entity_type.value if hasattr(r.entity_type, "value") else str(r.entity_type),
            "entityId": r.entity_id,
            "timestamp": r.created_at.isoformat() if r.created_at else None,
            "createdAt": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


async def get_queue_health(db: AsyncSession) -> dict[str, Any]:
    by_status = await _group_count(db, GenerationJob.status)
    failed_rows = (
        (
            await db.execute(
                select(GenerationJob)
                .where(GenerationJob.status == GenerationJobStatus.FAILED)
                .order_by(GenerationJob.created_at.desc())
                .limit(5)
            )
        )
        .scalars()
        .all()
    )
    return {
        "queued": by_status.get("queued", 0),
        "processing": by_status.get("processing", 0),
        "completed": by_status.get("completed", 0),
        "failed": by_status.get("failed", 0),
        "cancelled": by_status.get("cancelled", 0),
        "averageDurationSeconds": 0.0,
        "counts": by_status,
        "recentFailures": [
            {
                "id": str(j.id),
                "ticketId": str(j.ticket_id),
                "error": j.error_message,
                "errorMessage": j.error_message,
                "retryCount": j.retry_count,
                "createdAt": j.created_at.isoformat() if j.created_at else None,
            }
            for j in failed_rows
        ],
    }


async def get_recent_test_cases(db: AsyncSession, limit: int = 10) -> list[dict[str, Any]]:
    rows = (
        (
            await db.execute(
                select(TestCase).order_by(TestCase.created_at.desc()).limit(min(max(limit, 1), 50))
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": str(tc.id),
            "testCaseId": tc.test_case_id,
            "ticketId": str(tc.ticket_id),
            "title": tc.title,
            "module": tc.module,
            "type": tc.type.value if hasattr(tc.type, "value") else str(tc.type),
            "priority": tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
            "status": tc.status.value if hasattr(tc.status, "value") else str(tc.status),
            "createdAt": tc.created_at.isoformat() if tc.created_at else None,
        }
        for tc in rows
    ]


async def get_export_status(db: AsyncSession, limit: int = 10) -> dict[str, Any]:
    by_status = await _group_count(db, ExportJob.status)
    rows = (
        (
            await db.execute(
                select(ExportJob).order_by(ExportJob.created_at.desc()).limit(min(max(limit, 1), 50))
            )
        )
        .scalars()
        .all()
    )
    return {
        "recent": [
            {
                "id": str(e.id),
                "format": e.format.value if hasattr(e.format, "value") else str(e.format),
                "status": e.status.value if hasattr(e.status, "value") else str(e.status),
                "testCaseCount": e.test_case_count,
                "fileName": e.file_name,
                "errorMessage": e.error_message,
                "completedAt": e.completed_at.isoformat() if e.completed_at else None,
                "createdAt": e.created_at.isoformat() if e.created_at else None,
            }
            for e in rows
        ],
        "totals": {
            "completed": by_status.get("completed", 0),
            "failed": by_status.get("failed", 0),
            "queued": by_status.get("queued", 0),
            "processing": by_status.get("processing", 0),
        },
        "counts": by_status,
    }


async def get_token_usage_trend(db: AsyncSession, days: int = 30) -> list[dict[str, Any]]:
    since = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=max(days, 1))
    day_expr = cast(TokenUsage.created_at, DATE)
    rows = (
        await db.execute(
            select(
                day_expr,
                func.coalesce(func.sum(TokenUsage.cost_euro), 0),
                func.coalesce(func.sum(TokenUsage.input_tokens), 0),
                func.coalesce(func.sum(TokenUsage.output_tokens), 0),
                func.coalesce(func.sum(TokenUsage.cached_input_tokens), 0),
                func.coalesce(func.sum(TokenUsage.cache_write_input_tokens), 0),
                func.coalesce(func.sum(TokenUsage.input_audio_tokens), 0),
                func.coalesce(func.sum(TokenUsage.output_audio_tokens), 0),
                func.count(TokenUsage.id),
            )
            .where(TokenUsage.created_at >= since)
            .group_by(day_expr)
            .order_by(day_expr)
        )
    ).all()
    return [
        {
            "date": str(d),
            "cost": float(c),
            "costEuro": float(c),
            "inputTokens": int(i),
            "inputCachedTokens": int(cached),
            "inputUncachedTokens": max(0, int(i) - int(cached)),
            "cacheWriteInputTokens": int(cache_write),
            "inputAudioTokens": int(input_audio),
            "outputTokens": int(o),
            "outputAudioTokens": int(output_audio),
            "totalTokens": (
                int(i) + int(cache_write) + int(input_audio) + int(o) + int(output_audio)
            ),
            "calls": int(cnt),
        }
        for d, c, i, o, cached, cache_write, input_audio, output_audio, cnt in rows
    ]
