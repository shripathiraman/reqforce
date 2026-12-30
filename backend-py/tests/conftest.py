from __future__ import annotations

import asyncio
import os
import subprocess
import sys
from collections.abc import AsyncGenerator, Awaitable, Callable, Generator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from uuid import uuid4

import psycopg
import pytest
from httpx import ASGITransport, AsyncClient, MockTransport
from psycopg import sql
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from src.celery_app import celery_app
from src.config import settings
from src.database import get_db
from src.main import app
from src.pipeline import worker
from src.pipeline.jira.dependencies import get_jira_client
from tests.fake_jira import API, FakeJira, Headers
from tests.fake_llm import Execute, Provider

# A queue in memory, so that the tests need no Redis
celery_app.conf.update(broker_url="memory://")

BACKEND = Path(__file__).parent.parent

Alembic = Callable[..., subprocess.CompletedProcess[str]]


@pytest.fixture
async def client() -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as async_client:
        yield async_client


def connect(database: str) -> psycopg.Connection:
    return psycopg.connect(
        host=settings.db_host,
        port=settings.db_port,
        user=settings.db_user,
        password=settings.db_password,
        dbname=database,
        autocommit=True,
        connect_timeout=3,
    )


@pytest.fixture
def empty_database() -> Generator[str, None, None]:
    """Name of a new, empty database on the configured PostgreSQL server."""
    try:
        admin = connect("postgres")
    except psycopg.OperationalError as error:
        if os.environ.get("CI"):
            raise
        pytest.skip(f"needs PostgreSQL, start it with `npm run redis:up`: {error}")

    name = f"reqforge_test_{uuid4().hex}"
    with admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        yield name
        admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))


@pytest.fixture
def alembic(empty_database: str) -> Alembic:
    """Run an Alembic command against the test database, as a deployment does."""

    def run(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, "-m", "alembic", *args],
            cwd=BACKEND,
            env={**os.environ, "DB_NAME": empty_database},
            capture_output=True,
            text=True,
        )

    return run


@pytest.fixture
async def migrated_client(
    empty_database: str, alembic: Alembic, client: AsyncClient
) -> AsyncGenerator[AsyncClient, None]:
    """API client backed by a new database that only Alembic has set up."""
    result = alembic("upgrade", "head")
    assert result.returncode == 0, result.stderr

    engine = create_async_engine(settings.database_url.rsplit("/", 1)[0] + f"/{empty_database}")

    async def test_db() -> AsyncGenerator[AsyncSession, None]:
        async with AsyncSession(engine, expire_on_commit=False, autoflush=False) as session:
            yield session

    app.dependency_overrides[get_db] = test_db
    yield client
    del app.dependency_overrides[get_db]
    await engine.dispose()


@pytest.fixture
def execute(empty_database: str) -> Execute:
    def run(query: str, *values: object) -> list[tuple[Any, ...]]:
        with connect(empty_database) as connection:
            cursor = connection.execute(query, values)  # type: ignore[arg-type]
            return cursor.fetchall() if cursor.description else []

    return run


@pytest.fixture
def provider() -> Provider:
    return Provider()


SignIn = Callable[[str, str], Awaitable[dict[str, str]]]


@pytest.fixture
def sign_in(migrated_client: AsyncClient, empty_database: str) -> SignIn:
    """Create a user with a role and return the headers of a logged-in session."""

    async def run(name: str, role: str) -> dict[str, str]:
        account = {"email": f"{name.lower()}@example.com", "password": "Correct-horse-1"}
        await migrated_client.post("/api/v1/auth/register", json={"name": name, **account})
        with connect(empty_database) as database:
            database.execute(
                "UPDATE users SET role = %s WHERE email = %s", (role, account["email"])
            )
        session = await migrated_client.post("/api/v1/auth/login", json=account)
        return {"Authorization": f"Bearer {session.json()['accessToken']}"}

    return run


@pytest.fixture
def jira() -> Iterator[FakeJira]:
    fake = FakeJira()

    async def client() -> AsyncGenerator[AsyncClient, None]:
        async with fake.client() as connection:
            yield connection

    app.dependency_overrides[get_jira_client] = client
    yield fake
    del app.dependency_overrides[get_jira_client]


@pytest.fixture
async def jira_admin(migrated_client: AsyncClient, sign_in: SignIn) -> Headers:
    headers = await sign_in("ada", "admin")
    await migrated_client.patch(
        "/api/v1/settings/jira",
        headers=headers,
        json={
            "jiraBaseUrl": "https://jira.example.com",
            "serviceAccountEmail": "svc@example.com",
            "serviceAccountToken": "synthetic",
        },
    )
    return headers


@pytest.fixture
def monitor(migrated_client: AsyncClient, jira_admin: Headers) -> Callable[..., Any]:
    async def run(key: str, **options: Any) -> None:
        response = await migrated_client.post(
            f"{API}/projects",
            headers=jira_admin,
            json={"projectKey": key, "projectName": key, "pollingEnabled": True, **options},
        )
        assert response.status_code == 201, response.text

    return run


@pytest.fixture
def run_jobs(
    empty_database: str, provider: Provider, monkeypatch: pytest.MonkeyPatch
) -> Callable[[], Awaitable[list[str]]]:
    """Do what the Celery worker does with the jobs that were sent. Retries follow at once."""

    @asynccontextmanager
    async def llm_connection() -> AsyncGenerator[AsyncClient, None]:
        async with AsyncClient(transport=MockTransport(provider)) as http:
            yield http

    monkeypatch.setattr(settings, "db_name", empty_database)
    monkeypatch.setattr(worker, "llm_connection", llm_connection)

    async def run() -> list[str]:
        """The names of the jobs that ran."""
        done = []
        for name, arguments in sent_jobs():
            result = await asyncio.to_thread(celery_app.tasks[name].apply, arguments)
            if result.failed():
                raise result.result
            done.append(name.rsplit(".", 1)[1])
        return done

    sent_jobs()
    return run


@pytest.fixture
def stop_queue(monkeypatch: pytest.MonkeyPatch) -> Callable[[], None]:
    def run() -> None:
        # Nothing listens on this port
        monkeypatch.setattr(celery_app.conf, "broker_url", "redis://127.0.0.1:1/0")
        monkeypatch.setattr(celery_app.conf, "task_publish_retry", False)
        monkeypatch.setattr(celery_app.amqp, "_producer_pool", None)
        monkeypatch.setattr(celery_app, "_pool", None)

    return run


def sent_jobs() -> list[tuple[str, list[Any]]]:
    """Take all jobs out of the queues."""
    jobs = []
    with celery_app.connection_for_write() as connection:
        for queue in ("requirement-parsing", "requirement-scoring", "generation"):
            with connection.SimpleQueue(celery_app.amqp.queues[queue]) as waiting:
                while waiting.qsize():
                    message = waiting.get_nowait()
                    message.ack()
                    jobs.append((message.headers["task"], message.payload[0]))
    return jobs
