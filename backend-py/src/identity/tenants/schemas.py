from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from src.identity.tenants.models import TenantPlan, TenantStatus


class CreateTenantRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    slug: str = Field(min_length=1, max_length=255)
    plan: TenantPlan = TenantPlan.STANDARD
    monthlyBudget: Decimal = Decimal("50.00")
    ownerId: UUID
    metadata: dict[str, Any] | None = None


class UpdateTenantRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    plan: TenantPlan | None = None
    status: TenantStatus | None = None
    monthlyBudget: Decimal | None = None
    metadata: dict[str, Any] | None = None


class TenantResponse(BaseModel):
    id: UUID
    name: str
    slug: str
    plan: str
    status: str
    monthlyBudget: Decimal
    ownerId: UUID
    metadata: dict[str, Any] | None = None
    createdAt: datetime
    updatedAt: datetime
