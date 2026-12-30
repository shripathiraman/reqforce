from __future__ import annotations

from typing import Annotated, Any

import httpx
from fastapi import APIRouter, Depends

from src.dependencies import Admin, Db, User
from src.platform.llm.dependencies import Llm
from src.platform.settings import branding, llm, service
from src.platform.settings.branding import Branding
from src.platform.settings.llm_schemas import (
    LlmConnectionResult,
    LlmSettings,
    ProviderStatus,
    TestLlmConnectionRequest,
    TestWorkflowRequest,
    WorkflowTestResult,
)
from src.platform.settings.schemas import (
    BudgetSettings,
    BudgetUsageResponse,
    ConnectionTestResponse,
    FeatureFlagsResponse,
    JiraWorkspaceConfigRequest,
    JiraWorkspaceConfigResponse,
    UpdateFeatureFlagsRequest,
)

router = APIRouter(prefix="/settings", tags=["settings"])

LlmClient = Annotated[httpx.AsyncClient, Depends(llm.get_llm_http_client)]


@router.get("/llm")
async def read_llm_settings(_admin: Admin, db: Db) -> LlmSettings:
    return await llm.get_llm_settings(db)


@router.patch("/llm")
async def patch_llm_settings(dto: LlmSettings, admin: Admin, db: Db) -> LlmSettings:
    return await llm.update_llm_settings(db, dto, admin.sub)


@router.post("/llm/test-connection")
async def test_llm_connection(
    dto: TestLlmConnectionRequest, _admin: Admin, client: LlmClient
) -> LlmConnectionResult:
    return await llm.check_connection(client, dto.provider, dto.api_key)


@router.post("/llm/test-workflow")
async def test_workflow(dto: TestWorkflowRequest, admin: Admin, service: Llm) -> WorkflowTestResult:
    return await service.test_workflow(admin.user_id, admin.role, dto.workflow)


@router.get("/llm/provider-statuses")
async def read_provider_statuses(_admin: Admin, db: Db) -> list[ProviderStatus]:
    return await llm.get_provider_statuses(db)


@router.post("/llm/reset")
async def reset_llm_settings(admin: Admin, db: Db) -> LlmSettings:
    return await llm.reset_llm_settings(db, admin.sub)


@router.get("/budget", response_model=BudgetSettings)
async def read_budget_settings(_admin: Admin, db: Db) -> dict[str, Any]:
    return await service.get_budget_settings(db)


@router.patch("/budget", response_model=BudgetSettings)
async def patch_budget_settings(dto: BudgetSettings, admin: Admin, db: Db) -> dict[str, Any]:
    return await service.update_budget_settings(db, dto, admin.sub)


@router.get("/budget/usage")
async def read_budget_usage(_admin: Admin, db: Db) -> BudgetUsageResponse:
    return await service.get_budget_usage(db)


# Every page asks which features are on, so every user may read the flags
@router.get("/feature-flags", response_model_exclude_none=True)
async def read_feature_flags(_user: User, db: Db) -> FeatureFlagsResponse:
    return await service.get_feature_flags(db)


@router.patch("/feature-flags", response_model_exclude_none=True)
async def patch_feature_flags(
    dto: UpdateFeatureFlagsRequest, admin: Admin, db: Db
) -> FeatureFlagsResponse:
    return await service.update_feature_flags(db, dto, admin.sub)


@router.post("/feature-flags/reset")
async def reset_feature_flags(admin: Admin, db: Db) -> FeatureFlagsResponse:
    return await service.reset_feature_flags(db, admin.sub)


# Public, because the sign-in page shows the name, icon and colour
@router.get("/branding")
async def read_branding(db: Db) -> Branding:
    return await branding.get_branding(db)


@router.put("/branding")
async def put_branding(dto: Branding, admin: Admin, db: Db) -> Branding:
    return await branding.replace_branding(db, dto, admin.sub)


@router.get("/jira")
async def read_jira_config(_admin: Admin, db: Db) -> JiraWorkspaceConfigResponse:
    return await service.get_jira_workspace_config(db)


@router.patch("/jira")
async def patch_jira_config(
    dto: JiraWorkspaceConfigRequest, admin: Admin, db: Db
) -> JiraWorkspaceConfigResponse:
    return await service.update_jira_workspace_config(db, dto, admin.sub)


@router.post("/jira/test-connection")
async def test_jira_connection(
    dto: JiraWorkspaceConfigRequest, _admin: Admin, db: Db
) -> ConnectionTestResponse:
    return await service.test_jira_connection(db, dto)
