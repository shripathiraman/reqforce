from __future__ import annotations

from pydantic import BaseModel


class DependencyStatus(BaseModel):
    database: bool
    redis: bool


class HealthResponse(BaseModel):
    status: str
    service: str = "reqforge-backend-py"
    dependencies: DependencyStatus | None = None
