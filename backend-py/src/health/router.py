from __future__ import annotations

from fastapi import APIRouter, Response, status

from src.database import check_db_health
from src.health.schemas import DependencyStatus, HealthResponse
from src.redis import check_redis_health

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthResponse)
@router.get("/ready", response_model=HealthResponse)
async def readiness(response: Response) -> HealthResponse:
    db_ok = await check_db_health()
    redis_ok = await check_redis_health()
    all_ok = db_ok and redis_ok

    if not all_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthResponse(
        status="ok" if all_ok else "degraded",
        dependencies=DependencyStatus(database=db_ok, redis=redis_ok),
    )


@router.get("/live", response_model=HealthResponse)
async def liveness() -> HealthResponse:
    return HealthResponse(status="ok")
