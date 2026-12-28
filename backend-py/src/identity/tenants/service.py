from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError, NotFoundError
from src.identity.tenants.models import Tenant, TenantStatus
from src.identity.tenants.schemas import (
    CreateTenantRequest,
    TenantResponse,
    UpdateTenantRequest,
)


def _to_response(t: Tenant) -> TenantResponse:
    return TenantResponse(
        id=t.id,
        name=t.name,
        slug=t.slug,
        plan=t.plan.value if hasattr(t.plan, "value") else str(t.plan),
        status=t.status.value if hasattr(t.status, "value") else str(t.status),
        monthlyBudget=t.monthly_budget,
        ownerId=t.owner_id,
        metadata=t.metadata_,
        createdAt=t.created_at,
        updatedAt=t.updated_at,
    )


async def create_tenant(db: AsyncSession, dto: CreateTenantRequest) -> TenantResponse:
    existing = (
        await db.execute(select(Tenant).where(Tenant.slug == dto.slug.strip().lower()))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(f"Tenant slug '{dto.slug}' already exists")

    tenant = Tenant(
        name=dto.name.strip(),
        slug=dto.slug.strip().lower(),
        plan=dto.plan,
        status=TenantStatus.ACTIVE,
        monthly_budget=dto.monthlyBudget,
        owner_id=dto.ownerId,
        metadata_=dto.metadata,
    )
    db.add(tenant)
    await db.commit()
    await db.refresh(tenant)
    return _to_response(tenant)


async def list_tenants(db: AsyncSession) -> list[TenantResponse]:
    rows = (await db.execute(select(Tenant).order_by(Tenant.created_at.desc()))).scalars().all()
    return [_to_response(t) for t in rows]


async def get_tenant_by_id(db: AsyncSession, tenant_id: UUID) -> TenantResponse:
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise NotFoundError("Tenant not found")
    return _to_response(tenant)


async def update_tenant(
    db: AsyncSession, tenant_id: UUID, dto: UpdateTenantRequest
) -> TenantResponse:
    tenant = await db.get(Tenant, tenant_id)
    if tenant is None:
        raise NotFoundError("Tenant not found")
    if dto.name is not None:
        tenant.name = dto.name.strip()
    if dto.plan is not None:
        tenant.plan = dto.plan
    if dto.status is not None:
        tenant.status = dto.status
    if dto.monthlyBudget is not None:
        tenant.monthly_budget = dto.monthlyBudget
    if dto.metadata is not None:
        tenant.metadata_ = dto.metadata
    await db.commit()
    await db.refresh(tenant)
    return _to_response(tenant)
