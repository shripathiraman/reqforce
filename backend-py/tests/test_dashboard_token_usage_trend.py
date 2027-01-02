from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

import pytest
from httpx import AsyncClient
from tests.conftest import connect


@pytest.fixture
async def auth(migrated_client: AsyncClient) -> tuple[dict[str, str], UUID]:
    session = await migrated_client.post(
        "/api/v1/auth/register",
        json={"name": "Ada", "email": "ada@example.com", "password": "Correct-horse-1"},
    )
    payload = session.json()
    return {"Authorization": f"Bearer {payload['accessToken']}"}, UUID(payload["user"]["id"])


async def test_token_usage_trend_returns_full_token_breakdown(
    migrated_client: AsyncClient, empty_database: str, auth: tuple[dict[str, str], UUID]
) -> None:
    headers, user_id = auth
    today = datetime.now(UTC).replace(tzinfo=None, hour=12, minute=0, second=0, microsecond=0)

    with connect(empty_database) as connection:
        connection.execute(
            "INSERT INTO token_usage"
            " (user_id, provider, model, action_type, input_tokens, output_tokens,"
            " cached_input_tokens, cache_write_input_tokens, input_audio_tokens,"
            " output_audio_tokens, cost_euro, latency_ms, status, created_at)"
            " VALUES (%s, 'openai', 'gpt-4o', 'generation', %s, %s, %s, %s, %s, %s,"
            " 0.01, 120, 'success', %s)",
            (user_id, 1000, 400, 300, 120, 50, 25, today),
        )
        connection.execute(
            "INSERT INTO token_usage"
            " (user_id, provider, model, action_type, input_tokens, output_tokens,"
            " cached_input_tokens, cache_write_input_tokens, input_audio_tokens,"
            " output_audio_tokens, cost_euro, latency_ms, status, created_at)"
            " VALUES (%s, 'openai', 'gpt-4o', 'parsing', %s, %s, %s, %s, %s, %s,"
            " 0.02, 80, 'success', %s)",
            (user_id, 500, 200, 100, 80, 10, 5, today),
        )

    response = await migrated_client.get(
        "/api/v1/dashboard/token-usage-trend?days=7", headers=headers
    )

    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == 1
    assert rows[0]["date"] == today.date().isoformat()
    assert rows[0]["inputTokens"] == 1500
    assert rows[0]["inputCachedTokens"] == 400
    assert rows[0]["inputUncachedTokens"] == 1100
    assert rows[0]["cacheWriteInputTokens"] == 200
    assert rows[0]["inputAudioTokens"] == 60
    assert rows[0]["outputTokens"] == 600
    assert rows[0]["outputAudioTokens"] == 30
    assert rows[0]["totalTokens"] == 2390
    assert rows[0]["calls"] == 2
