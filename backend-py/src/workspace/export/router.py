from __future__ import annotations

import csv
import io
import os
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from fastapi.responses import FileResponse
from openpyxl import Workbook
from pydantic import BaseModel, ConfigDict
from sqlalchemy import distinct, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.workspace.export.models import ExportFormat, ExportJob, ExportStatus
from src.workspace.test_cases.models import TestCase, TestStep

router = APIRouter(prefix="/export", tags=["exports"])

EXPORT_DIR = "/tmp/reqforge_exports"
os.makedirs(EXPORT_DIR, exist_ok=True)


class CreateExportRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    format: ExportFormat = ExportFormat.CSV
    exportName: str | None = None
    filters: dict[str, Any] | None = None


def _ser(e: ExportJob) -> dict[str, Any]:
    return {
        "id": str(e.id),
        "userId": str(e.user_id),
        "format": e.format.value if hasattr(e.format, "value") else str(e.format),
        "status": e.status.value if hasattr(e.status, "value") else str(e.status),
        "filters": e.filters,
        "testCaseCount": e.test_case_count,
        "fileName": e.file_name,
        "exportName": e.export_name,
        "fileSize": e.file_size,
        "errorMessage": e.error_message,
        "completedAt": e.completed_at.isoformat() if e.completed_at else None,
        "createdAt": e.created_at.isoformat() if e.created_at else None,
    }


@router.get("/preview")
async def export_preview(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    rows = (
        (await db.execute(select(TestCase).order_by(TestCase.created_at.desc()).limit(10)))
        .scalars()
        .all()
    )
    return {
        "count": len(rows),
        "sample": [
            {
                "id": str(tc.id),
                "testCaseId": tc.test_case_id,
                "title": tc.title,
                "module": tc.module,
                "type": tc.type.value if hasattr(tc.type, "value") else str(tc.type),
                "priority": tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
                "status": tc.status.value if hasattr(tc.status, "value") else str(tc.status),
            }
            for tc in rows
        ],
    }


@router.get("/modules")
async def export_modules(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[str]:
    rows = (
        await db.execute(
            select(distinct(TestCase.module)).where(TestCase.module.is_not(None))
        )
    ).scalars().all()
    return [m for m in rows if m]


@router.get("")
async def list_exports(
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = (
        (await db.execute(select(ExportJob).order_by(ExportJob.created_at.desc())))
        .scalars()
        .all()
    )
    return [_ser(r) for r in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_export(
    dto: CreateExportRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    test_cases = (
        (await db.execute(select(TestCase).order_by(TestCase.test_case_id.asc())))
        .scalars()
        .all()
    )

    ext = "xlsx" if dto.format == ExportFormat.EXCEL else "csv"
    stamp = datetime.now(UTC).strftime("%Y%m%d_%H%M%S")
    file_name = f"reqforge-export-{stamp}.{ext}"
    file_path = os.path.join(EXPORT_DIR, file_name)

    if dto.format == ExportFormat.EXCEL:
        wb = Workbook()
        ws = wb.active
        ws.title = "Test Cases"
        ws.append(["ID", "Title", "Module", "Type", "Priority", "Status", "Steps"])
        for tc in test_cases:
            steps = (
                (
                    await db.execute(
                        select(TestStep)
                        .where(TestStep.test_case_id == tc.id)
                        .order_by(TestStep.step_number)
                    )
                )
                .scalars()
                .all()
            )
            steps_text = "\n".join(f"{s.step_number}. {s.action} -> {s.expected_result}" for s in steps)
            ws.append(
                [
                    tc.test_case_id,
                    tc.title,
                    tc.module or "",
                    tc.type.value if hasattr(tc.type, "value") else str(tc.type),
                    tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
                    tc.status.value if hasattr(tc.status, "value") else str(tc.status),
                    steps_text,
                ]
            )
        wb.save(file_path)
    else:
        with open(file_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["ID", "Title", "Module", "Type", "Priority", "Status"])
            for tc in test_cases:
                writer.writerow(
                    [
                        tc.test_case_id,
                        tc.title,
                        tc.module or "",
                        tc.type.value if hasattr(tc.type, "value") else str(tc.type),
                        tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
                        tc.status.value if hasattr(tc.status, "value") else str(tc.status),
                    ]
                )

    job = ExportJob(
        user_id=user.user_id,
        format=dto.format,
        status=ExportStatus.COMPLETED,
        filters=dto.filters,
        test_case_count=len(test_cases),
        file_path=file_path,
        file_name=file_name,
        export_name=dto.exportName or file_name,
        file_size=os.path.getsize(file_path),
        completed_at=datetime.now(UTC),
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return _ser(job)


@router.get("/{job_id}")
async def get_export(
    job_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    job = await db.get(ExportJob, job_id)
    if job is None:
        raise NotFoundError("Export job not found")
    return _ser(job)


@router.get("/{job_id}/download")
async def download_export(
    job_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = await db.get(ExportJob, job_id)
    if job is None or not job.file_path or not os.path.exists(job.file_path):
        raise NotFoundError("Export file not found")
    media = (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        if job.format == ExportFormat.EXCEL
        else "text/csv"
    )
    return FileResponse(job.file_path, media_type=media, filename=job.file_name or "export")


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_export(
    job_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> Response:
    job = await db.get(ExportJob, job_id)
    if job is None:
        raise NotFoundError("Export job not found")
    if job.file_path and os.path.exists(job.file_path):
        os.remove(job.file_path)
    await db.delete(job)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
