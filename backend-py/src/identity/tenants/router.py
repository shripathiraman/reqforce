from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, require_roles
from src.identity.tenants.schemas import (
    CreateTenantRequest,
    TenantResponse,
    UpdateTenantRequest,
)
from src.identity.tenants.service import (
    create_tenant,
    get_tenant_by_id,
    list_tenants,
    update_tenant,
)

router = APIRouter(prefix="/admin/tenants", tags=["Tenants"])


@router.post("", response_model=TenantResponse, status_code=status.HTTP_201_CREATED)
async def post_tenant(
    dto: CreateTenantRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> TenantResponse:
    return await create_tenant(db, dto)


@router.get("", response_model=list[TenantResponse])
async def get_tenants(
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> list[TenantResponse]:
    return await list_tenants(db)


@router.get("/{tenant_id}", response_model=TenantResponse)
async def get_tenant(
    tenant_id: UUID,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> TenantResponse:
    return await get_tenant_by_id(db, tenant_id)


@router.put("/{tenant_id}", response_model=TenantResponse)
async def put_tenant(
    tenant_id: UUID,
    dto: UpdateTenantRequest,
    _admin: CurrentUser = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> TenantResponse:
    return await update_tenant(db, tenant_id, dto)
