"""The spec is docs/specs/requirement-review.md."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

import pytest
from httpx import AsyncClient, Response
from src.workspace.hitl.tasks import expire_stale_hitl_reviews
from tests.conftest import SignIn, sent_jobs
from tests.fake_jira import API, FakeJira, Headers, issue
from tests.fake_llm import GROQ, Execute, Provider
from tests.test_requirement_scoring import ai  # noqa: F401
from tests.test_ticket_processing import (
    CRITERIA,
    STORY,
    RunJobs,
    document,
    download,  # noqa: F401
    keys,  # noqa: F401
    parsed,
    reviewed,
    ticket,  # noqa: F401
)

HITL = "/api/v1/hitl"
Get = Callable[[], Awaitable[Any]]


@pytest.fixture
def unsure(download: Any, provider: Provider, run_jobs: RunJobs) -> Get:  # noqa: F811
    """Download DM-1 and score it with so little confidence that a person must decide."""

    async def run() -> None:
        provider.answers[GROQ] = [parsed(), reviewed(confidence=40)]
        await download()
        await run_jobs()

    return run


@pytest.fixture
def reviews(migrated_client: AsyncClient, jira_admin: Headers) -> Get:
    async def run() -> Any:
        return (await migrated_client.get(f"{HITL}/tasks/all", headers=jira_admin)).json()

    return run


@pytest.fixture
def decide(migrated_client: AsyncClient, jira_admin: Headers, reviews: Get) -> Any:
    """Decide in the review queue, or on the ticket."""

    async def run(where: str, decision: str, reason: str | None = None) -> Response:
        [review] = await reviews()
        path = (
            f"{HITL}/tasks/{review['id']}/decide"
            if where == "queue"
            else f"{API}/tickets/{review['jiraTicketId']}/review"
        )
        body = {"decision": decision, "reason": reason}
        return await migrated_client.post(path, headers=jira_admin, json=body)

    return run


def messages(execute: Execute) -> list[tuple[Any, ...]]:
    return execute(
        "SELECT u.name, n.type::text, n.message FROM notifications n"
        " JOIN users u ON u.id = n.user_id ORDER BY u.name, n.created_at"
    )


def user_id(execute: Execute, name: str) -> str:
    return str(execute("SELECT id FROM users WHERE name = %s", name)[0][0])


@pytest.mark.usefixtures("keys")
async def test_a_ticket_that_needs_a_person_gets_a_review(
    unsure: Get, reviews: Get, ticket: Any, execute: Execute  # noqa: F811
) -> None:
    await unsure()

    [review] = await reviews()
    assert review["jiraTicketId"] == (await ticket())["id"]
    # Eight of nine points
    assert (review["status"], review["initialScore"]) == ("pending", 100)
    assert review["assignedTo"] == user_id(execute, "ada")
    snapshot = review["requirementSnapshot"]
    # What was scored, and not the parser's rewording of it
    assert (snapshot["ticketKey"], snapshot["title"]) == ("DM-1", STORY)
    assert snapshot["description"] == "Reduce login time by 20%"
    assert snapshot["acceptanceCriteria"] == CRITERIA
    assert snapshot["improvements"] == ["Name the roles"]
    assert "confidence is 40%" in snapshot["reason"]
    assert execute(
        "SELECT round(extract(epoch FROM expires_at - now()) / 3600) FROM hitl_reviews"
    ) == [(24,)]
    # Once, although this person is both the starter and the reviewer
    [(name, kind, text)] = messages(execute)
    assert (name, kind) == ("ada", "hitl_review_required")
    assert "scored 100%" in text


@pytest.mark.usefixtures("keys")
async def test_the_lead_with_the_fewest_open_reviews_gets_it(
    unsure: Get, reviews: Get, sign_in: SignIn, execute: Execute
) -> None:
    await sign_in("Busy", "qa_lead")
    await sign_in("Free", "qa_lead")
    await sign_in("Gone", "qa_lead")
    execute("UPDATE users SET status = 'inactive' WHERE name = 'Gone'")
    execute(
        "INSERT INTO hitl_reviews (tenant_id, jira_ticket_id, assigned_to)"
        " SELECT tenant_id, uuid_generate_v4(), id FROM users WHERE name = 'Busy'"
    )

    await unsure()

    assert user_id(execute, "Free") in [review["assignedTo"] for review in await reviews()]
    assert [name for name, *_ in messages(execute)] == ["Free", "ada"]


@pytest.mark.parametrize("where", ["queue", "ticket"])
@pytest.mark.usefixtures("keys")
async def test_an_approval_starts_the_test_generation(
    unsure: Get, reviews: Get, decide: Any, ticket: Any, execute: Execute, where: str  # noqa: F811
) -> None:
    await unsure()

    response = await decide(where, "approved", "Clear enough")

    assert response.status_code == 200, response.text
    assert (await ticket())["status"] == "generation_queued"
    assert [name for name, _ in sent_jobs()] == ["src.pipeline.tasks.generate_tests"]
    [review] = await reviews()
    assert (review["status"], review["decision"]) == ("resolved", "approved")
    assert (review["decisionReason"], review["decidedBy"]) == (
        "Clear enough",
        user_id(execute, "ada"),
    )
    assert execute(
        "SELECT action_type::text, before_snapshot->>'status', after_snapshot->>'status',"
        " after_snapshot->>'reason' FROM audit_logs WHERE entity_type = 'jira_ticket'"
        " AND entity_id NOT LIKE 'sync:%%'"
    ) == [("approve", "review_required", "generation_queued", "Clear enough")]


@pytest.mark.parametrize("where", ["queue", "ticket"])
@pytest.mark.usefixtures("keys")
async def test_a_rejection_ends_the_ticket(
    unsure: Get, reviews: Get, decide: Any, ticket: Any, where: str  # noqa: F811
) -> None:
    await unsure()

    assert (await decide(where, "rejected")).status_code == 200

    assert (await ticket())["status"] == "rejected"
    assert sent_jobs() == []
    assert (await reviews())[0]["decision"] == "rejected"


@pytest.mark.parametrize("where", ["queue", "ticket"])
@pytest.mark.usefixtures("keys")
async def test_requested_changes_reach_the_person_who_started_it(
    unsure: Get, reviews: Get, decide: Any, ticket: Any, execute: Execute, where: str  # noqa: F811
) -> None:
    await unsure()
    execute("DELETE FROM notifications")

    assert (await decide(where, "requested_changes", "  ")).status_code == 422
    assert (await decide(where, "requested_changes", "Name the roles")).status_code == 200

    saved = await ticket()
    assert saved["status"] == "review_required"
    assert saved["lastError"] == "Changes requested: Name the roles"
    assert (await reviews())[0]["decision"] == "requested_changes"
    [(name, _, text)] = messages(execute)
    assert (name, "Name the roles" in text) == ("ada", True)


@pytest.mark.usefixtures("keys")
async def test_only_the_first_of_two_decisions_counts(
    unsure: Get, reviews: Get, decide: Any
) -> None:
    await unsure()

    answers = await asyncio.gather(decide("queue", "approved"), decide("ticket", "approved"))

    assert sorted(answer.status_code for answer in answers) == [200, 400]
    assert len(sent_jobs()) == 1
    assert len(await reviews()) == 1


@pytest.mark.usefixtures("keys")
async def test_only_a_lead_of_the_same_tenant_decides(
    migrated_client: AsyncClient, unsure: Get, reviews: Get, sign_in: SignIn, execute: Execute
) -> None:
    await unsure()
    [review] = await reviews()
    path = f"{HITL}/tasks/{review['id']}/decide"
    tester = await sign_in("Tess", "qa_tester")
    await sign_in("Olaf", "qa_lead")
    execute("UPDATE users SET tenant_id = uuid_generate_v4() WHERE name = 'Olaf'")
    # Signs in again, because the session holds the tenant
    login = {"email": "olaf@example.com", "password": "Correct-horse-1"}
    session = await migrated_client.post("/api/v1/auth/login", json=login)
    other = {"Authorization": f"Bearer {session.json()['accessToken']}"}

    body = {"decision": "approved"}
    assert (await migrated_client.post(path, headers=tester, json=body)).status_code == 403
    assert (await migrated_client.post(path, headers=other, json=body)).status_code == 404


async def test_nobody_can_change_the_status_past_a_review(
    migrated_client: AsyncClient, jira_admin: Headers, download: Any, ticket: Any  # noqa: F811
) -> None:
    await download(sync_mode="manual")

    await migrated_client.patch(
        f"{API}/tickets/{(await ticket())['id']}",
        headers=jira_admin,
        json={"status": "generation_queued", "module": "Login"},
    )

    saved = await ticket()
    assert (saved["status"], saved["module"]) == ("ready_for_parsing", "Login")


@pytest.mark.usefixtures("keys", "run_jobs")
async def test_an_overdue_review_expires_but_the_ticket_can_still_be_decided(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    unsure: Get,
    reviews: Get,
    ticket: Any,  # noqa: F811
    execute: Execute,
) -> None:
    await unsure()
    assert await asyncio.to_thread(expire_stale_hitl_reviews) == {"expired": 0}
    execute("DELETE FROM notifications")
    execute("UPDATE hitl_reviews SET expires_at = now() - interval '1 minute'")

    assert await asyncio.to_thread(expire_stale_hitl_reviews) == {"expired": 1}

    [review] = await reviews()
    assert review["status"] == "expired"
    [(name, _, text)] = messages(execute)
    assert (name, "on the ticket" in text) == ("ada", True)

    late = {"decision": "approved"}
    in_queue = await migrated_client.post(
        f"{HITL}/tasks/{review['id']}/decide", headers=jira_admin, json=late
    )
    on_ticket = await migrated_client.post(
        f"{API}/tickets/{review['jiraTicketId']}/review", headers=jira_admin, json=late
    )
    assert (in_queue.status_code, on_ticket.status_code) == (400, 200)
    assert (await ticket())["status"] == "generation_queued"
    assert sorted(review["status"] for review in await reviews()) == ["expired", "resolved"]


@pytest.mark.parametrize("cause", ["cancel", "process", "jira"])
@pytest.mark.usefixtures("keys")
async def test_a_review_ends_when_its_ticket_moves_on(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    jira: FakeJira,
    unsure: Get,
    reviews: Get,
    cause: str,
) -> None:
    await unsure()
    [review] = await reviews()
    if cause == "cancel":
        path, body = f"tickets/{review['jiraTicketId']}/cancel", {}
    elif cause == "process":
        path, body = "projects/process", {"ticketIds": [review["jiraTicketId"]]}
    else:
        jira.issues["DM"] = [issue("DM-1", "New title", description=document("New text"))]
        path, body = "projects/sync", {}

    response = await migrated_client.post(f"{API}/{path}", headers=jira_admin, json=body)

    assert response.status_code == 200, response.text
    assert [review["status"] for review in await reviews()] == ["expired"]


@pytest.mark.parametrize(("confidence", "status"), [(40, "pending"), (90, "expired")])
@pytest.mark.usefixtures("ai")
async def test_a_new_score_updates_or_ends_the_open_review(
    migrated_client: AsyncClient,
    jira_admin: Headers,
    provider: Provider,
    unsure: Get,
    reviews: Get,
    confidence: float,
    status: str,
) -> None:
    await unsure()
    [before] = await reviews()
    provider.answers[GROQ] = [
        reviewed(confidence=confidence, improvements=["Name the browser"])
    ]

    await migrated_client.post(
        f"/api/v1/requirement-scoring/{before['jiraTicketId']}/score", headers=jira_admin
    )

    [after] = await reviews()
    assert (after["id"], after["status"], after["decision"]) == (before["id"], status, None)
    if status == "pending":
        assert after["requirementSnapshot"]["improvements"] == ["Name the browser"]
        assert after["expiresAt"] == before["expiresAt"]
