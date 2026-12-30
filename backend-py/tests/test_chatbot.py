"""The contract is `frontend/src/services/chatbot.service.ts` and the legacy chatbot.service.ts."""

from __future__ import annotations

import pytest
from httpx import AsyncClient
from tests.conftest import SignIn, connect

SESSIONS = "/api/v1/chatbot/sessions"


@pytest.fixture
async def ada(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "qa_tester")


async def start_session(client: AsyncClient, headers: dict[str, str]) -> str:
    response = await client.post(SESSIONS, json={}, headers=headers)
    assert response.status_code == 201, response.text
    session_id: str = response.json()["id"]
    return session_id


async def test_a_message_from_the_chat_page_is_answered_and_saved(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    session_id = await start_session(migrated_client, ada)

    reply = await migrated_client.post(
        f"{SESSIONS}/{session_id}/messages", json={"message": "What is REQ-1?"}, headers=ada
    )

    assert reply.status_code == 201, reply.text
    assert (reply.json()["role"], reply.json()["sessionId"]) == ("assistant", session_id)
    history = await migrated_client.get(f"{SESSIONS}/{session_id}/messages", headers=ada)
    assert [(m["role"], m["content"]) for m in history.json()] == [
        ("user", "What is REQ-1?"),
        ("assistant", reply.json()["content"]),
    ]


async def test_an_empty_message_is_refused(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    session_id = await start_session(migrated_client, ada)

    reply = await migrated_client.post(
        f"{SESSIONS}/{session_id}/messages", json={"message": ""}, headers=ada
    )

    assert reply.status_code == 422


async def test_the_first_message_names_the_session(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    session_id = await start_session(migrated_client, ada)

    for message in ("a" * 120, "Second"):
        await migrated_client.post(
            f"{SESSIONS}/{session_id}/messages", json={"message": message}, headers=ada
        )

    sessions = await migrated_client.get(SESSIONS, headers=ada)
    assert [s["title"] for s in sessions.json()] == ["a" * 100]


async def test_a_deleted_session_leaves_the_list(
    migrated_client: AsyncClient, empty_database: str, ada: dict[str, str]
) -> None:
    kept = await start_session(migrated_client, ada)
    deleted = await start_session(migrated_client, ada)
    deleted_in_nestjs = await start_session(migrated_client, ada)
    with connect(empty_database) as database:
        database.execute(
            "UPDATE chat_sessions SET is_active = false WHERE id = %s", (deleted_in_nestjs,)
        )

    response = await migrated_client.delete(f"{SESSIONS}/{deleted}", headers=ada)

    assert response.status_code == 204
    sessions = await migrated_client.get(SESSIONS, headers=ada)
    assert [s["id"] for s in sessions.json()] == [kept]


async def test_a_deleted_session_cannot_be_used(
    migrated_client: AsyncClient, ada: dict[str, str]
) -> None:
    session_id = await start_session(migrated_client, ada)
    await migrated_client.delete(f"{SESSIONS}/{session_id}", headers=ada)

    messages = f"{SESSIONS}/{session_id}/messages"
    read = await migrated_client.get(messages, headers=ada)
    written = await migrated_client.post(messages, json={"message": "Hello"}, headers=ada)

    assert (read.status_code, written.status_code) == (404, 404)


async def test_only_the_owner_can_use_a_session(
    migrated_client: AsyncClient, ada: dict[str, str], sign_in: SignIn
) -> None:
    session_id = await start_session(migrated_client, ada)
    reply = await migrated_client.post(
        f"{SESSIONS}/{session_id}/messages", json={"message": "Hello"}, headers=ada
    )
    feedback = f"/api/v1/chatbot/messages/{reply.json()['id']}/feedback"
    bob = await sign_in("Bob", "admin")

    refused = [
        await migrated_client.get(f"{SESSIONS}/{session_id}/messages", headers=bob),
        await migrated_client.post(
            f"{SESSIONS}/{session_id}/messages", json={"message": "Hi"}, headers=bob
        ),
        await migrated_client.delete(f"{SESSIONS}/{session_id}", headers=bob),
        await migrated_client.patch(feedback, json={"rating": "negative"}, headers=bob),
    ]
    allowed = await migrated_client.patch(
        feedback, json={"rating": "positive", "comment": "Clear"}, headers=ada
    )

    assert [r.status_code for r in refused] == [404, 404, 404, 404]
    assert allowed.status_code == 200
    assert (allowed.json()["feedbackRating"], allowed.json()["feedbackComment"]) == (
        "positive",
        "Clear",
    )
