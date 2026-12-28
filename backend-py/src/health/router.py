from __future__ import annotations

import time
from datetime import UTC, datetime

from fastapi import APIRouter, Response, status

from src.database import check_db_health
from src.health.schemas import (
    ComponentHealth,
    DependencyStatus,
    HealthChecks,
    HealthResponse,
)
from src.pipeline.evaluation.engine import EvaluationEngine
from src.redis import check_redis_health

router = APIRouter(prefix="/health", tags=["health"])
_started_at = time.monotonic()
_eval_engine = EvaluationEngine()


@router.get("", response_model=HealthResponse)
@router.get("/ready", response_model=HealthResponse)
async def readiness(response: Response) -> HealthResponse:
    t0 = time.monotonic()
    db_ok = await check_db_health()
    db_ms = int((time.monotonic() - t0) * 1000)

    t1 = time.monotonic()
    redis_ok = await check_redis_health()
    redis_ms = int((time.monotonic() - t1) * 1000)

    all_ok = db_ok and redis_ok
    if not all_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return HealthResponse(
        status="healthy" if all_ok else "degraded",
        uptime=int(time.monotonic() - _started_at),
        timestamp=datetime.now(UTC).isoformat(),
        dependencies=DependencyStatus(database=db_ok, redis=redis_ok),
        checks=HealthChecks(
            database=ComponentHealth(status="up" if db_ok else "down", latencyMs=db_ms),
            redis=ComponentHealth(status="up" if redis_ok else "down", latencyMs=redis_ms),
            deepeval=ComponentHealth(
                status="up",
                message=f"Embedded engine ({_eval_engine.engine_name}: {_eval_engine.model_name})",
            ),
        ),
    )


@router.get("/live", response_model=HealthResponse)
async def liveness() -> HealthResponse:
    return HealthResponse(
        status="ok",
        uptime=int(time.monotonic() - _started_at),
        timestamp=datetime.now(UTC).isoformat(),
    )
