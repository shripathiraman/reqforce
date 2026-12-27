from __future__ import annotations

import json
from typing import Any

import redis.asyncio as aioredis

from src.config import settings

_redis_client: aioredis.Redis | None = None


def get_redis_client() -> aioredis.Redis:
    """Return shared async Redis client for caching and fast shared-state storage."""
    global _redis_client
    if _redis_client is None:
        _redis_client = aioredis.from_url(
            settings.redis_cache_url,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=5,
        )
    return _redis_client


async def close_redis_client() -> None:
    """Close shared Redis connection pool during app shutdown."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None


async def cache_get_json(key: str) -> Any | None:
    client = get_redis_client()
    raw = await client.get(key)
    if raw is None:
        return None
    return json.loads(raw)


async def cache_set_json(key: str, value: Any, ttl_seconds: int = 300) -> None:
    client = get_redis_client()
    await client.set(key, json.dumps(value), ex=ttl_seconds)


async def cache_delete(key: str) -> None:
    client = get_redis_client()
    await client.delete(key)


async def check_redis_health() -> bool:
    """Verify Redis connectivity."""
    try:
        client = get_redis_client()
        return bool(await client.ping())
    except Exception:
        return False
