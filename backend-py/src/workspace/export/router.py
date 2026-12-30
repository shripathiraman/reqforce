from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from src.dependencies import Db, Tester, User
from src.exceptions import NotFoundError
from src.workspace.export import service
from src.workspace.export.dependencies import own_export
from src.workspace.export.files import MEDIA_TYPES, file_exists
from src.workspace.export.models import ExportJob
from src.workspace.export.schemas import (
    CreateExportRequest,
    ExportHistory,
    ExportJobResponse,
    ExportPreview,
    PreviewQuery,
)

router = APIRouter(prefix="/export", tags=["exports"])


@router.get("/preview")
async def export_preview(
    query: Annotated[PreviewQuery, Query()], _user: User, db: Db
) -> ExportPreview:
    return await service.preview(db, query)


@router.get("/modules")
async def export_modules(_user: User, db: Db) -> list[str]:
    return await service.modules(db)


@router.get("")
async def list_exports(
    user: User,
    db: Db,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=100)] = 20,
) -> ExportHistory:
    """The exports of the signed-in user, newest first."""
    return await service.history(db, user.user_id, page, page_size)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ExportJobResponse)
async def create_export(dto: CreateExportRequest, user: Tester, db: Db) -> ExportJob:
    return await service.create_export(db, user.user_id, dto)


@router.get("/{job_id}", response_model=ExportJobResponse)
async def get_export(job: Annotated[ExportJob, Depends(own_export)]) -> ExportJob:
    return job


@router.get("/{job_id}/download")
async def download_export(job: Annotated[ExportJob, Depends(own_export)]) -> FileResponse:
    if not await run_in_threadpool(file_exists, job.file_path):
        raise NotFoundError("Export file not found")
    return FileResponse(
        str(job.file_path),
        media_type=MEDIA_TYPES.get(job.format, "application/octet-stream"),
        filename=job.file_name or "export",
    )


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_export(
    _user: Tester, job: Annotated[ExportJob, Depends(own_export)], db: Db
) -> None:
    await service.delete_export(db, job)
