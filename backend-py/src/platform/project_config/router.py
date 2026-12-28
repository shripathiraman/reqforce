from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, require_roles
from src.platform.project_config.schemas import (
    ConfigVersionResponse,
    ProjectConfigResponse,
    RollbackConfigRequest,
    TestRulesRequest,
    UpsertProjectConfigRequest,
)
from src.platform.project_config.service import (
    create_project_config,
    dry_run_rules,
    get_config_history,
    get_config_version,
    get_project_config,
    rollback_project_config,
    update_project_config,
)

router = APIRouter(prefix="/projects/{project_id}/scoring-config", tags=["project-scoring-config"])


@router.get("", response_model=ProjectConfigResponse)
async def read_project_config(
    project_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester", "viewer")),
    db: AsyncSession = Depends(get_db),
) -> ProjectConfigResponse:
    return await get_project_config(db, project_id)


@router.post("", response_model=ProjectConfigResponse, status_code=status.HTTP_201_CREATED)
async def post_project_config(
    project_id: UUID,
    dto: UpsertProjectConfigRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ProjectConfigResponse:
    return await create_project_config(db, project_id, dto, admin.user_id, tenant_id=admin.tenant_id)


@router.put("", response_model=ProjectConfigResponse)
async def put_project_config(
    project_id: UUID,
    dto: UpsertProjectConfigRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ProjectConfigResponse:
    return await update_project_config(db, project_id, dto, admin.user_id)


@router.get("/history", response_model=list[ConfigVersionResponse])
async def read_config_history(
    project_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> list[ConfigVersionResponse]:
    return await get_config_history(db, project_id)


@router.get("/versions/{version_id}", response_model=ConfigVersionResponse)
async def read_config_version(
    project_id: UUID,
    version_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> ConfigVersionResponse:
    return await get_config_version(db, project_id, version_id)


@router.post("/rollback", response_model=ProjectConfigResponse)
async def post_rollback_config(
    project_id: UUID,
    dto: RollbackConfigRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ProjectConfigResponse:
    return await rollback_project_config(db, project_id, dto.versionId, admin.user_id)


@router.post("/test")
async def post_test_rules(
    project_id: UUID,
    dto: TestRulesRequest,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    return await dry_run_rules(db, project_id, dto.rules, limit=dto.limit)
