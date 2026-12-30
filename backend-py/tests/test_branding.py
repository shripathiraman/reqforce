"""One look for everyone. Spec: docs/specs/branding.md."""

from __future__ import annotations

import base64
import struct
from typing import Any

import pytest
from httpx import AsyncClient
from tests.conftest import Execute, SignIn

URL = "/api/v1/settings/branding"
QYNTRA = {
    "appName": "Qyntra",
    "tagline": "Engineering Quality with Intelligence.",
    "primaryColor": "#7c3aed",
    "logo": None,
}


def png(width: int = 128, height: int = 128, size: int = 100) -> str:
    """The start of a PNG file, filled up to `size` bytes."""
    head = b"\x89PNG\r\n\x1a\n" + struct.pack(">I4sII", 13, b"IHDR", width, height)
    return "data:image/png;base64," + base64.b64encode(head.ljust(size, b"\0")).decode()


@pytest.fixture
async def admin(sign_in: SignIn) -> dict[str, str]:
    return await sign_in("Ada", "admin")


async def test_everyone_sees_what_an_admin_saved(
    migrated_client: AsyncClient, admin: dict[str, str]
) -> None:
    assert (await migrated_client.get(URL)).json() == QYNTRA

    look = {"appName": "Acme QA", "tagline": "", "primaryColor": "#0b5d7a", "logo": png()}
    saved = await migrated_client.put(URL, headers=admin, json=look)

    assert (saved.status_code, saved.json()) == (200, look)
    # Without signing in, as on the sign-in page
    assert (await migrated_client.get(URL)).json() == look


async def test_only_an_admin_changes_the_look(
    migrated_client: AsyncClient, sign_in: SignIn
) -> None:
    lee = await sign_in("Lee", "qa_lead")
    assert (await migrated_client.put(URL, headers=lee, json=QYNTRA)).status_code == 403
    assert (await migrated_client.put(URL, json=QYNTRA)).status_code == 401


@pytest.mark.parametrize(
    ("change", "reason"),
    [
        ({"appName": "   "}, "at least 1 character"),
        ({"appName": "x" * 41}, "at most 40 characters"),
        ({"tagline": "x" * 81}, "at most 80 characters"),
        ({"primaryColor": "red;}"}, "pattern"),
        # Yellow. WebAIM: 1.07:1 on white
        ({"primaryColor": "#ffff00"}, "too light"),
        # 4.54:1 on white, but less on a highlighted menu item
        ({"primaryColor": "#767676"}, "too light"),
        ({"logo": "https://example.com/logo.png"}, "PNG"),
        ({"logo": "data:image/png;base64,PHN2Zz4="}, "PNG"),
        ({"logo": "data:image/png;base64,!!"}, "PNG"),
        ({"logo": png(128, 64)}, "square"),
        ({"logo": png(32, 32)}, "64 to 1024"),
        ({"logo": png(size=200 * 1024 + 1)}, "200 KB"),
    ],
)
async def test_a_look_that_does_not_work_is_refused(
    migrated_client: AsyncClient, admin: dict[str, str], change: dict[str, Any], reason: str
) -> None:
    response = await migrated_client.put(URL, headers=admin, json={**QYNTRA, **change})

    assert response.status_code == 422
    assert reason in response.text
    assert (await migrated_client.get(URL)).json() == QYNTRA


async def test_the_audit_log_names_a_new_icon_but_does_not_keep_the_picture(
    migrated_client: AsyncClient, admin: dict[str, str], execute: Execute
) -> None:
    await migrated_client.put(URL, headers=admin, json={**QYNTRA, "logo": png(128, 128)})
    await migrated_client.put(URL, headers=admin, json={**QYNTRA, "logo": png(256, 256)})

    entries = execute(
        "SELECT entity_id, before_snapshot, after_snapshot FROM audit_logs"
        " WHERE entity_type = 'configuration' ORDER BY created_at"
    )
    assert [entry[0] for entry in entries] == ["Branding", "Branding"]
    before, after = (snapshot["value"]["logo"] for snapshot in entries[1][1:])
    assert before.startswith("[image ") and after.startswith("[image ")
    assert before != after
    assert len(after) < 30
