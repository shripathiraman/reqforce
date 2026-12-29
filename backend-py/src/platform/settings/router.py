from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, require_roles
from src.platform.settings.schemas import (
    BudgetUsageResponse,
    ConnectionTestResponse,
    GenericSettingsPayload,
    TestLlmConnectionRequest,
    TestWorkflowConnectivityRequest,
    UpdateBudgetSettingsRequest,
    UpdateJiraWorkspaceConfigRequest,
)
from src.platform.settings.service import (
    get_budget_settings,
    get_budget_usage,
    get_feature_flags,
    get_jira_workspace_config,
    get_llm_settings,
    get_provider_statuses,
    reset_feature_flags,
    reset_llm_settings,
    test_jira_connection,
    test_llm_connection,
    test_workflow_connectivity,
    update_budget_settings,
    update_feature_flags,
    update_jira_workspace_config,
    update_llm_settings,
)

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("/llm")
async def read_llm_settings(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_llm_settings(db)


@router.patch("/llm")
async def patch_llm_settings(
    dto: GenericSettingsPayload,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await update_llm_settings(db, dto.model_dump(exclude_unset=True), admin.sub)


@router.post("/llm/test-connection", response_model=ConnectionTestResponse)
async def post_test_llm_connection(
    dto: TestLlmConnectionRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
) -> ConnectionTestResponse:
    return await test_llm_connection(dto.provider, dto.apiKey)


@router.post("/llm/test-workflow", response_model=ConnectionTestResponse)
async def post_test_workflow_connectivity(
    dto: TestWorkflowConnectivityRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ConnectionTestResponse:
    return await test_workflow_connectivity(db, dto.workflow)


@router.get("/llm/provider-statuses")
async def read_provider_statuses(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    return await get_provider_statuses(db)


@router.post("/llm/reset")
async def post_reset_llm_settings(
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await reset_llm_settings(db, admin.sub)


@router.get("/budget")
async def read_budget_settings(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_budget_settings(db)


@router.patch("/budget")
async def patch_budget_settings(
    dto: UpdateBudgetSettingsRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await update_budget_settings(db, dto.model_dump(exclude_unset=True), admin.sub)


@router.get("/budget/usage", response_model=BudgetUsageResponse)
async def read_budget_usage(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> BudgetUsageResponse:
    return await get_budget_usage(db)


@router.get("/feature-flags")
async def read_feature_flags(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_feature_flags(db)


@router.patch("/feature-flags")
async def patch_feature_flags(
    dto: GenericSettingsPayload,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await update_feature_flags(db, dto.model_dump(exclude_unset=True), admin.sub)


@router.post("/feature-flags/reset")
async def post_reset_feature_flags(
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await reset_feature_flags(db, admin.sub)


@router.get("/jira")
async def read_jira_workspace_config(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await get_jira_workspace_config(db)


@router.patch("/jira")
async def patch_jira_workspace_config(
    dto: UpdateJiraWorkspaceConfigRequest,
    admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await update_jira_workspace_config(db, dto.model_dump(exclude_unset=True), admin.sub)


@router.post("/jira/test-connection", response_model=ConnectionTestResponse)
async def post_test_jira_connection(
    dto: UpdateJiraWorkspaceConfigRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> ConnectionTestResponse:
    return await test_jira_connection(dto.model_dump(exclude_unset=True), db)
