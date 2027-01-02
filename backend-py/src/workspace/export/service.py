from __future__ import annotations

import math
import re
from collections import defaultdict
from datetime import UTC, datetime, time, timedelta
from uuid import UUID, uuid4

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import BadRequestError
from src.schemas import paginate
from src.workspace.export.files import DIRECTORY, EXTENSIONS, delete_file, write_file
from src.workspace.export.models import ExportFormat, ExportJob, ExportStatus
from src.workspace.export.schemas import (
    CreateExportRequest,
    ExportFilters,
    ExportHistory,
    ExportJobResponse,
    ExportPreview,
    PreviewQuery,
)
from src.workspace.test_cases.models import TestCase, TestStep

# Estimates from the NestJS backend
BYTES_PER_TEST_CASE = {
    ExportFormat.CSV: 500,
    ExportFormat.EXCEL: 800,
    ExportFormat.PDF: 1200,
    ExportFormat.ZEPHYR: 600,
    ExportFormat.GHERKIN: 400,
}
TEST_CASES_PER_SECOND = {
    ExportFormat.CSV: 200,
    ExportFormat.EXCEL: 100,
    ExportFormat.PDF: 50,
    ExportFormat.ZEPHYR: 150,
    ExportFormat.GHERKIN: 200,
}


def _conditions(filters: ExportFilters) -> list[ColumnElement[bool]]:
    equals = {
        TestCase.status: filters.status,
        TestCase.priority: filters.priority,
        TestCase.type: filters.test_case_type,
        TestCase.module: filters.module,
    }
    conditions: list[ColumnElement[bool]] = [
        column == value for column, value in equals.items() if value
    ]
    keys = [key.strip() for key in (filters.ticket_key or "").split(",") if key.strip()]
    if keys:
        conditions.append(TestCase.traceability_link.in_(keys))
    if filters.start_date:
        conditions.append(TestCase.created_at >= datetime.combine(filters.start_date, time.min))
    if filters.end_date:
        day_after = filters.end_date + timedelta(days=1)
        conditions.append(TestCase.created_at < datetime.combine(day_after, time.min))
    return conditions


async def preview(db: AsyncSession, query: PreviewQuery) -> ExportPreview:
    count = await db.scalar(select(func.count(TestCase.id)).where(*_conditions(query))) or 0
    seconds = max(1, math.ceil(count / TEST_CASES_PER_SECOND[query.format]))
    minutes = math.ceil(seconds / 60)
    return ExportPreview(
        records=count,
        estimated_size=_readable_size(count * BYTES_PER_TEST_CASE[query.format]),
        estimated_time=f"{seconds} sec" if seconds < 60 else f"{minutes}-{minutes + 1} min",
    )


def _readable_size(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    if size < 1024**2:
        return f"{size / 1024:.0f} KB"
    return f"{size / 1024**2:.1f} MB"


async def modules(db: AsyncSession) -> list[str]:
    names = await db.scalars(
        select(TestCase.module).where(TestCase.module != "").distinct().order_by(TestCase.module)
    )
    return [name for name in names if name]


async def create_export(db: AsyncSession, user_id: UUID, dto: CreateExportRequest) -> ExportJob:
    extension = EXTENSIONS.get(dto.format)
    if extension is None:
        raise BadRequestError(
            f"{dto.format.value.upper()} export is not available. Choose CSV, Excel, Zephyr or Gherkin."
        )
    selected = (
        [TestCase.id.in_(dto.test_case_ids)] if dto.test_case_ids else _conditions(dto.filters)
    )
    test_cases = (
        await db.scalars(select(TestCase).where(*selected).order_by(TestCase.test_case_id))
    ).all()
    if not test_cases:
        raise BadRequestError("No test cases found matching the specified criteria")

    now = datetime.now(UTC)
    job_id = uuid4()
    name = dto.export_name or _default_name(dto, now)
    path = DIRECTORY / f"{job_id}.{extension}"
    size = await run_in_threadpool(
        write_file,
        path,
        dto.format,
        test_cases,
        await _steps(db, [t.id for t in test_cases]),
        dto.config,
    )
    job = ExportJob(
        id=job_id,
        user_id=user_id,
        format=dto.format,
        status=ExportStatus.COMPLETED,
        filters=dto.filters.model_dump(mode="json", by_alias=True, exclude_none=True),
        test_case_count=len(test_cases),
        file_path=str(path),
        file_name=f"{_file_name(name)}.{extension}",
        export_name=name,
        file_size=size,
        completed_at=now,
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return job


def _default_name(dto: CreateExportRequest, now: datetime) -> str:
    """The name that the page suggests, such as `login-csv-2026-01-31`."""
    module = "-".join((dto.filters.module or "all").lower().split())
    return f"{module}-{dto.format.value}-{now:%Y-%m-%d}"


def _file_name(name: str) -> str:
    """Letters, digits and dashes, at most 100 characters."""
    return "-".join(re.sub(r"[^\w\s-]", "", name.lower()).split())[:100] or "test-cases"


async def _steps(db: AsyncSession, test_case_ids: list[UUID]) -> dict[UUID, list[TestStep]]:
    steps: dict[UUID, list[TestStep]] = defaultdict(list)
    for step in await db.scalars(
        select(TestStep)
        .where(TestStep.test_case_id.in_(test_case_ids))
        .order_by(TestStep.step_number)
    ):
        steps[step.test_case_id].append(step)
    return steps


async def history(db: AsyncSession, user_id: UUID, page: int, page_size: int) -> ExportHistory:
    own = ExportJob.user_id == user_id
    total = await db.scalar(select(func.count(ExportJob.id)).where(own)) or 0
    jobs = await db.scalars(
        select(ExportJob)
        .where(own)
        .order_by(ExportJob.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    return ExportHistory(
        data=[ExportJobResponse.model_validate(job) for job in jobs],
        pagination=paginate(page, page_size, total),
    )


async def delete_export(db: AsyncSession, job: ExportJob) -> None:
    await run_in_threadpool(delete_file, job.file_path)
    await db.delete(job)
    await db.commit()
