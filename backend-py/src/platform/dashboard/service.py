from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import DATE
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditLog
from src.pipeline.generator.models import GenerationJob, GenerationJobStatus
from src.pipeline.jira.models import JiraTicket
from src.platform.settings.service import get_budget_usage
from src.platform.token_usage.models import TokenUsage
from src.workspace.export.models import ExportJob
from src.workspace.test_cases.models import TestCase


async def _group_count(db: AsyncSession, col) -> dict[str, int]:
    rows = (await db.execute(select(col, func.count()).group_by(col))).all()
    return {(k.value if hasattr(k, "value") else str(k)): int(v) for k, v in rows if k is not None}


async def get_test_case_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(TestCase.id)))).scalar_one() or 0)
    by_status = await _group_count(db, TestCase.status)
    by_type = await _group_count(db, TestCase.type)
    by_priority = await _group_count(db, TestCase.priority)
    return {"total": total, "byStatus": by_status, "byType": by_type, "byPriority": by_priority}


async def get_generation_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(GenerationJob.id)))).scalar_one() or 0)
    by_status = await _group_count(db, GenerationJob.status)
    return {"total": total, "byStatus": by_status}


async def get_ticket_stats(db: AsyncSession) -> dict[str, Any]:
    total = int((await db.execute(select(func.count(JiraTicket.id)))).scalar_one() or 0)
    by_status = await _group_count(db, JiraTicket.status)
    return {"total": total, "byStatus": by_status}


async def get_dashboard_metrics(db: AsyncSession) -> dict[str, Any]:
    return {
        "testCases": await get_test_case_stats(db),
        "generation": await get_generation_stats(db),
        "tickets": await get_ticket_stats(db),
        "budget": (await get_budget_usage(db)).model_dump(),
    }


async def get_summary(db: AsyncSession) -> dict[str, Any]:
    metrics = await get_dashboard_metrics(db)
    return {
        "totalTickets": metrics["tickets"]["total"],
        "totalTestCases": metrics["testCases"]["total"],
        "totalGenerationJobs": metrics["generation"]["total"],
        "budget": metrics["budget"],
        "pipelineStatus": metrics["tickets"]["byStatus"],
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
            "actionType": r.action_type.value if hasattr(r.action_type, "value") else str(r.action_type),
            "entityType": r.entity_type.value if hasattr(r.entity_type, "value") else str(r.entity_type),
            "entityId": r.entity_id,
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
                .order_by(GenerationJob.updated_at.desc())
                .limit(10)
            )
        )
        .scalars()
        .all()
    )
    return {
        "counts": by_status,
        "recentFailures": [
            {
                "id": str(j.id),
                "ticketId": str(j.ticket_id),
                "errorMessage": j.error_message,
                "retryCount": j.retry_count,
                "updatedAt": j.updated_at.isoformat() if j.updated_at else None,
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
        "counts": by_status,
        "recent": [
            {
                "id": str(e.id),
                "format": e.format.value if hasattr(e.format, "value") else str(e.format),
                "status": e.status.value if hasattr(e.status, "value") else str(e.status),
                "fileName": e.file_name,
                "testCaseCount": e.test_case_count,
                "createdAt": e.created_at.isoformat() if e.created_at else None,
            }
            for e in rows
        ],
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
            "costEuro": float(c),
            "inputTokens": int(i),
            "outputTokens": int(o),
            "calls": int(cnt),
        }
        for d, c, i, o, cnt in rows
    ]
