from __future__ import annotations

import os
import subprocess
import sys
from collections.abc import AsyncGenerator, Awaitable, Callable, Generator
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from httpx import ASGITransport, AsyncClient
from psycopg import sql
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from src.config import settings
from src.database import get_db
from src.main import app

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
