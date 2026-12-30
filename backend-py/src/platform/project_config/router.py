from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status

from src.dependencies import Admin, Db, Lead
from src.identity.security import CurrentUser, require_roles
from src.pipeline.requirement_scoring.dry_run import dry_run
from src.pipeline.requirement_scoring.schemas import DryRunResult
from src.platform.project_config.schemas import (
    ConfigVersionResponse,
    DryRunRequest,
    ProjectConfigResponse,
    RollbackConfigRequest,
    UpsertProjectConfigRequest,
)
from src.platform.project_config.service import (
    create_project_config,
    get_config_history,
    get_config_version,
    get_project_config,
    rollback_project_config,
    update_project_config,
)

router = APIRouter(prefix="/projects/{project_id}/scoring-config", tags=["project-scoring-config"])


@router.get("")
async def read_project_config(
    project_id: UUID,
    _user: Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead", "qa_tester", "viewer"))],
    db: Db,
) -> ProjectConfigResponse:
    return await get_project_config(db, project_id)


@router.post("", status_code=status.HTTP_201_CREATED)
async def post_project_config(
    project_id: UUID,
    dto: UpsertProjectConfigRequest,
    admin: Admin,
    db: Db,
) -> ProjectConfigResponse:
    return await create_project_config(db, project_id, dto, admin.user_id, tenant_id=admin.tenant_id)


@router.put("")
async def put_project_config(
    project_id: UUID,
    dto: UpsertProjectConfigRequest,
    admin: Admin,
    db: Db,
) -> ProjectConfigResponse:
    return await update_project_config(db, project_id, dto, admin.user_id)


@router.get("/history")
async def read_config_history(
    project_id: UUID,
    _user: Lead,
    db: Db,
) -> list[ConfigVersionResponse]:
    return await get_config_history(db, project_id)


@router.get("/versions/{version_id}")
async def read_config_version(
    project_id: UUID,
    version_id: UUID,
    _user: Lead,
    db: Db,
) -> ConfigVersionResponse:
    return await get_config_version(db, project_id, version_id)


@router.post("/rollback")
async def post_rollback_config(
    project_id: UUID,
    dto: RollbackConfigRequest,
    admin: Admin,
    db: Db,
) -> ProjectConfigResponse:
    return await rollback_project_config(db, project_id, dto.versionId, admin.user_id)


@router.post("/test")
async def post_test_rules(
    project_id: UUID,
    dto: DryRunRequest,
    _user: Lead,
    db: Db,
) -> list[DryRunResult]:
    return await dry_run(db, project_id, dto.rules, dto.limit)
