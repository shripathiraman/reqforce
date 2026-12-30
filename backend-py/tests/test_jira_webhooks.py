"""Jira tells ReqForce that a ticket changed. Spec: docs/specs/jira-ticket-sync.md."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
from collections.abc import AsyncGenerator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any

import pytest
from httpx import AsyncClient, Response
from src.celery_app import celery_app
from src.config import settings
from src.pipeline.jira import tasks
from src.pipeline.jira.webhooks import is_signed
from tests.conftest import SignIn, sent_jobs
from tests.fake_jira import API, FakeJira, Headers, issue
from tests.fake_llm import Execute

URL = f"{API}/webhooks"
Create = Callable[..., Awaitable[dict[str, Any]]]


@pytest.fixture
def create(migrated_client: AsyncClient, jira_admin: Headers) -> Create:
    async def run(**options: Any) -> dict[str, Any]:
        response = await migrated_client.post(
            URL, headers=jira_admin, json={"name": "DM tickets", **options}
        )
        assert response.status_code == 201, response.text
        result: dict[str, Any] = response.json()
        return result

    return run


@pytest.fixture
def work(
    empty_database: str, jira: FakeJira, monkeypatch: pytest.MonkeyPatch
) -> Callable[[], Awaitable[list[str]]]:
    """Do what the worker does with the jobs that a delivery sent."""

    @asynccontextmanager
    async def connection() -> AsyncGenerator[AsyncClient, None]:
        async with jira.client() as client:
            yield client

    monkeypatch.setattr(settings, "db_name", empty_database)
    monkeypatch.setattr(tasks, "jira_connection", connection)
    sent_jobs()

    async def run() -> list[str]:
        jobs = [job for job in sent_jobs() if job[0].endswith("sync_changed_ticket")]
        for name, arguments in jobs:
            await asyncio.to_thread(celery_app.tasks[name].apply, arguments)
        return [arguments[1] for _, arguments in jobs]

    return run


async def deliver(
    client: AsyncClient,
    webhook: dict[str, Any],
    key: str = "DM-1",
    event: str = "jira:issue_updated",
    signature: str | None = None,
) -> Response:
    # Jira's own spacing and order, which differ from what a JSON library would write
    body = f'{{"timestamp":1, "webhookEvent" : "{event}","issue":{{"key":"{key}"}}}}'.encode()
    secret = webhook["secret"].encode()
    signature = signature or "sha256=" + hmac.new(secret, body, hashlib.sha256).hexdigest()
    path = webhook["callbackUrl"].removeprefix("https://reqforce.example.com")
    return await client.post(
        path, content=body, headers={"X-Hub-Signature": signature, "Content-Type": "application/json"}
    )


async def summaries(client: AsyncClient, headers: Headers) -> dict[str, str]:
    data = (await client.get(f"{API}/tickets?pageSize=100", headers=headers)).json()["data"]
    return {ticket["jiraKey"]: ticket["summary"] for ticket in data}


def test_the_signature_matches_the_example_of_atlassian() -> None:
    """developer.atlassian.com/cloud/jira/platform/webhooks"""
    secret = "It's a Secret to Everybody"
    digest = "a4771c39fbe90f317c7824e83ddef3caae9cb3d976c214ace1f2937e133263c9"

    assert is_signed(secret, b"Hello World!", f"sha256={digest}")
    assert not is_signed(secret, b"Hello World?", f"sha256={digest}")
    assert not is_signed(secret, b"Hello World!", None)
    assert not is_signed(secret, b"Hello World!", "sha256=\u00e9")


async def test_a_new_webhook_shows_its_secret_once(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    create: Create,
    execute: Execute,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "app_base_url", "https://reqforce.example.com/")

    webhook = await create()

    assert len(webhook["secret"]) >= 32
    assert webhook["callbackUrl"] == (
        f"https://reqforce.example.com/api/v1/jira/webhooks/receive/{webhook['id']}"
    )
    assert webhook["events"] == ["jira:issue_created", "jira:issue_updated"]
    listed = (await migrated_client.get(URL, headers=jira_admin)).json()
    assert [w["id"] for w in listed] == [webhook["id"]]
    assert "secret" not in listed[0]
    [(stored,)] = execute("SELECT secret FROM jira_webhooks")
    assert webhook["secret"] not in stored
    audit = (await migrated_client.get("/api/v1/audit/logs", headers=jira_admin)).text
    assert webhook["id"] in audit
    assert webhook["secret"] not in audit


async def test_a_delivery_downloads_the_ticket_that_changed(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    monitor: Any,
    jira: FakeJira,
    create: Create,
    work: Any,
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Changed in Jira"), issue("DM-2", "Not named")]
    webhook = await create(projectKey="DM")

    response = await deliver(migrated_client, webhook)

    assert response.status_code == 200, response.text
    assert response.json()["accepted"] is True
    # Jira waits for the answer, so the download is left to the worker
    assert jira.fetches == []
    assert await work() == ["DM-1"]
    assert await summaries(migrated_client, jira_admin) == {"DM-1": "Changed in Jira"}
    [listed] = (await migrated_client.get(URL, headers=jira_admin)).json()
    assert listed["triggerCount"] == 1
    assert listed["lastTriggeredAt"]


@pytest.mark.parametrize("signature", ["sha256=" + "0" * 64, "nonsense"])
async def test_a_delivery_with_a_wrong_signature_is_refused(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    monitor: Any,
    create: Create,
    work: Any,
    signature: str,
) -> None:
    await monitor("DM")
    webhook = await create()

    response = await deliver(migrated_client, webhook, signature=signature)

    assert response.status_code == 401
    assert await work() == []
    [listed] = (await migrated_client.get(URL, headers=jira_admin)).json()
    assert listed["triggerCount"] == 0


async def test_a_delivery_without_a_signature_is_refused(
    migrated_client: AsyncClient, create: Create
) -> None:
    webhook = await create()

    response = await migrated_client.post(f"{URL}/receive/{webhook['id']}", json={})

    assert response.status_code == 401


@pytest.mark.parametrize(
    ("options", "key", "event"),
    [
        ({"events": ["jira:issue_created"]}, "DM-1", "jira:issue_updated"),
        ({}, "DM-1", "comment_created"),
        ({"projectKey": "DM"}, "OPS-1", "jira:issue_updated"),
        ({}, "SECRET-1", "jira:issue_updated"),
        ({}, "not a key", "jira:issue_updated"),
        ({"active": False}, "DM-1", "jira:issue_updated"),
    ],
    ids=["event not chosen", "other event", "other project", "not monitored", "no key", "off"],
)
async def test_other_deliveries_start_nothing(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    monitor: Any,
    create: Create,
    work: Any,
    options: dict[str, Any],
    key: str,
    event: str,
) -> None:
    await monitor("DM")
    await monitor("OPS")
    active = options.pop("active", True)
    webhook = await create(**options)
    await migrated_client.patch(
        f"{URL}/{webhook['id']}", headers=jira_admin, json={"active": active}
    )

    response = await deliver(migrated_client, webhook, key, event)

    # An error would make Jira send it again
    assert response.status_code == 200, response.text
    assert response.json()["accepted"] is False
    assert await work() == []


async def test_a_delivery_keeps_to_the_filters_of_the_project(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    monitor: Any,
    jira: FakeJira,
    create: Create,
    work: Any,
) -> None:
    await monitor("DM", allowedIssueTypes=["story"], triggerStatuses=["To Do"])
    jira.issues["DM"] = [
        issue("DM-1", "Fits"),
        issue("DM-2", "Wrong type", issuetype={"name": "Bug"}),
        issue("DM-3", "Wrong status", status={"name": "Done"}),
    ]
    webhook = await create()
    for key in ("DM-1", "DM-2", "DM-3", "DM-4"):
        await deliver(migrated_client, webhook, key)

    await work()

    assert await summaries(migrated_client, jira_admin) == {"DM-1": "Fits"}


async def test_a_download_that_fails_is_tried_again(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    monitor: Any,
    jira: FakeJira,
    create: Create,
    work: Any,
) -> None:
    await monitor("DM")
    jira.issues["DM"] = [issue("DM-1", "Log in")]
    jira.failures = 2
    webhook = await create()
    await deliver(migrated_client, webhook)

    await work()

    assert await summaries(migrated_client, jira_admin) == {"DM-1": "Log in"}
    assert len(jira.fetches) == 3


async def test_a_download_that_keeps_failing_ends(
    migrated_client: AsyncClient, monitor: Any, jira: FakeJira, create: Create, work: Any
) -> None:
    await monitor("DM")
    jira.failures = 100
    webhook = await create()
    await deliver(migrated_client, webhook)

    await work()

    assert len(jira.fetches) == 4


async def test_jira_is_asked_to_send_again_when_the_queue_is_down(
    migrated_client: AsyncClient, monitor: Any, create: Create, stop_queue: Callable[[], None]
) -> None:
    await monitor("DM")
    webhook = await create()
    stop_queue()

    assert (await deliver(migrated_client, webhook)).status_code == 503


async def test_an_admin_changes_and_deletes_a_webhook(
    migrated_client: AsyncClient, jira_admin: Headers, create: Create
) -> None:
    webhook = await create()
    address = f"{URL}/{webhook['id']}"

    changed = await migrated_client.patch(
        address, headers=jira_admin, json={"name": "New", "events": ["jira:issue_created"]}
    )
    deleted = await migrated_client.delete(address, headers=jira_admin)

    assert (changed.json()["name"], changed.json()["events"]) == ("New", ["jira:issue_created"])
    assert deleted.status_code == 204
    assert (await deliver(migrated_client, webhook)).status_code == 404
    audit = (await migrated_client.get("/api/v1/audit/logs", headers=jira_admin)).json()
    assert json.dumps(audit).count(webhook["id"]) >= 3


@pytest.mark.parametrize(
    "body", [{}, {"name": "A", "events": []}, {"name": "A", "events": ["jira:issue_deleted"]}]
)
async def test_a_webhook_that_cannot_work_is_refused(
    migrated_client: AsyncClient, jira_admin: Headers, body: dict[str, Any]
) -> None:
    assert (await migrated_client.post(URL, headers=jira_admin, json=body)).status_code == 422


async def test_a_webhook_for_a_project_that_is_not_monitored_is_refused(
    migrated_client: AsyncClient, jira_admin: Headers
) -> None:
    response = await migrated_client.post(
        URL, headers=jira_admin, json={"name": "A", "projectKey": "NOPE"}
    )

    assert response.status_code == 404


async def test_only_admins_manage_webhooks(migrated_client: AsyncClient, sign_in: SignIn) -> None:
    headers = await sign_in("lee", "qa_lead")

    assert (await migrated_client.get(URL, headers=headers)).status_code == 403
    assert (await migrated_client.post(URL, headers=headers, json={"name": "A"})).status_code == 403
