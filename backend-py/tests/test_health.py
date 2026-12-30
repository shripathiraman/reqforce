from __future__ import annotations

from unittest.mock import AsyncMock, patch

from httpx import AsyncClient


async def test_liveness(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health/live")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "reqforge-backend-py"


async def test_readiness_ok(client: AsyncClient) -> None:
    with (
        patch("src.health.router.check_db_health", new=AsyncMock(return_value=True)),
        patch("src.health.router.check_redis_health", new=AsyncMock(return_value=True)),
    ):
        response = await client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["dependencies"] == {"database": True, "redis": True}
    assert body["checks"]["database"]["status"] == "up"
    assert body["checks"]["redis"]["status"] == "up"
    assert body["checks"]["deepeval"]["status"] == "up"


async def test_readiness_degraded(client: AsyncClient) -> None:
    with (
        patch("src.health.router.check_db_health", new=AsyncMock(return_value=True)),
        patch("src.health.router.check_redis_health", new=AsyncMock(return_value=False)),
    ):
        response = await client.get("/api/v1/health")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["checks"]["database"]["status"] == "up"
    assert body["checks"]["redis"]["status"] == "down"


async def test_api_reference_carries_the_product_name(client: AsyncClient) -> None:
    response = await client.get("/api/openapi.json")
    assert response.json()["info"]["title"] == "Qyntra API"
