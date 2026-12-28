from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class DependencyStatus(BaseModel):
    database: bool
    redis: bool


class ComponentHealth(BaseModel):
    status: Literal["up", "down"]
    latencyMs: int | None = None
    message: str | None = None


class HealthChecks(BaseModel):
    database: ComponentHealth
    redis: ComponentHealth
    deepeval: ComponentHealth


class HealthResponse(BaseModel):
    status: str
    service: str = "reqforge-backend-py"
    version: str = "2.0.0"
    uptime: int = 0
    timestamp: str | None = None
    dependencies: DependencyStatus | None = None
    checks: HealthChecks | None = None
