"""When a session ends. The rules are in docs/specs/sessions.md."""

from __future__ import annotations

from collections.abc import Callable

import pytest
from httpx import AsyncClient
from src.identity.security import create_jwt_token
from tests.conftest import SignIn
from tests.fake_llm import Execute

AUTH = "/api/v1/auth"
MINUTE = 60
HOUR = 60 * MINUTE
# The account that sign_in creates for Ada
ACCOUNT = {"email": "ada@example.com", "password": "Correct-horse-1"}

Headers = dict[str, str]
PassTime = Callable[..., None]


@pytest.fixture
async def ada(sign_in: SignIn) -> Headers:
    return await sign_in("Ada", "qa_tester")


@pytest.fixture
def pass_time(execute: Execute) -> PassTime:
    """Let time pass for every session, with or without activity at the end of it."""

    def run(minutes: int, *, active: bool = False) -> None:
        execute("UPDATE user_sessions SET started_at = started_at - %s * interval '1 min'", minutes)
        if not active:
            execute(
                "UPDATE user_sessions SET last_active_at = last_active_at - %s * interval '1 min'",
                minutes,
            )

    return run


async def is_signed_in(client: AsyncClient, headers: Headers) -> bool:
    status = (await client.get(f"{AUTH}/me", headers=headers)).status_code
    assert status in (200, 401)
    return status == 200


async def test_a_session_lasts_longer_than_15_minutes(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime
) -> None:
    pass_time(29)

    assert await is_signed_in(migrated_client, ada)


async def test_a_session_ends_after_30_minutes_without_activity(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime
) -> None:
    pass_time(30)

    assert not await is_signed_in(migrated_client, ada)


async def test_activity_extends_the_session_but_other_requests_do_not(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime
) -> None:
    pass_time(20)
    response = await migrated_client.post(f"{AUTH}/session/activity", headers=ada)
    pass_time(20)

    assert response.json()["idleSecondsLeft"] == 30 * MINUTE
    # An open page asks for news all the time, also when nobody is there
    assert await is_signed_in(migrated_client, ada)
    pass_time(10)
    assert not await is_signed_in(migrated_client, ada)


async def test_activity_cannot_revive_a_session_that_ended(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime
) -> None:
    pass_time(30)

    response = await migrated_client.post(f"{AUTH}/session/activity", headers=ada)

    assert response.status_code == 401
    assert not await is_signed_in(migrated_client, ada)


async def test_a_session_ends_after_8_hours_even_with_activity(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime
) -> None:
    pass_time(7 * 60 + 59, active=True)
    response = await migrated_client.post(f"{AUTH}/session/activity", headers=ada)

    assert 0 < response.json()["secondsLeft"] <= MINUTE
    pass_time(1, active=True)
    assert not await is_signed_in(migrated_client, ada)


async def test_signing_in_says_how_long_the_session_lasts(
    migrated_client: AsyncClient, ada: Headers
) -> None:
    session = await migrated_client.post(f"{AUTH}/login", json=ACCOUNT)

    assert session.json()["session"] == {
        "idleSecondsLeft": 30 * MINUTE,
        "secondsLeft": 8 * HOUR,
    }


async def test_signing_out_ends_only_the_session_of_this_browser(
    migrated_client: AsyncClient, ada: Headers
) -> None:
    session = await migrated_client.post(f"{AUTH}/login", json=ACCOUNT)
    laptop = {"Authorization": f"Bearer {session.json()['accessToken']}"}

    await migrated_client.post(f"{AUTH}/logout", headers=laptop)

    assert not await is_signed_in(migrated_client, laptop)
    assert await is_signed_in(migrated_client, ada)


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("PATCH", "/suspend", None),
        ("PATCH", "", {"status": "suspended"}),
        ("POST", "/reset-password", None),
        ("DELETE", "", None),
    ],
)
async def test_an_admin_who_blocks_a_person_ends_their_sessions(
    migrated_client: AsyncClient,
    ada: Headers,
    sign_in: SignIn,
    method: str,
    path: str,
    body: dict[str, str] | None,
) -> None:
    admin = await sign_in("Grace", "admin")
    ada_id = (await migrated_client.get(f"{AUTH}/me", headers=ada)).json()["id"]

    response = await migrated_client.request(
        method, f"/api/v1/users/{ada_id}{path}", headers=admin, json=body
    )

    assert response.is_success, response.text
    assert not await is_signed_in(migrated_client, ada)
    assert await is_signed_in(migrated_client, admin)


async def test_a_new_role_counts_at_once(
    migrated_client: AsyncClient, sign_in: SignIn
) -> None:
    grace, ada = await sign_in("Grace", "admin"), await sign_in("Ada", "admin")
    ada_id = (await migrated_client.get(f"{AUTH}/me", headers=ada)).json()["id"]

    await migrated_client.patch(
        f"/api/v1/users/{ada_id}", headers=grace, json={"role": "viewer"}
    )

    assert (await migrated_client.get("/api/v1/users", headers=ada)).status_code == 403


async def test_a_token_without_a_session_is_refused(
    migrated_client: AsyncClient, ada: Headers
) -> None:
    ada_id = (await migrated_client.get(f"{AUTH}/me", headers=ada)).json()["id"]
    old_token = create_jwt_token({"sub": ada_id, "role": "admin"}, HOUR)

    assert not await is_signed_in(migrated_client, {"Authorization": f"Bearer {old_token}"})


async def test_signing_in_clears_away_sessions_that_ended(
    migrated_client: AsyncClient, ada: Headers, pass_time: PassTime, execute: Execute
) -> None:
    pass_time(30)

    await migrated_client.post(f"{AUTH}/login", json=ACCOUNT)

    assert execute("SELECT count(*) FROM user_sessions") == [(1,)]


async def test_a_blocked_person_must_sign_in_again_when_the_account_is_active_again(
    migrated_client: AsyncClient, ada: Headers, sign_in: SignIn
) -> None:
    admin = await sign_in("Grace", "admin")
    ada_id = (await migrated_client.get(f"{AUTH}/me", headers=ada)).json()["id"]

    for status in ("suspended", "active"):
        response = await migrated_client.patch(
            f"/api/v1/users/{ada_id}", headers=admin, json={"status": status}
        )
        assert response.status_code == 200, response.text

    assert not await is_signed_in(migrated_client, ada)
