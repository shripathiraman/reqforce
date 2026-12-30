"""What a Celery task needs, because it runs outside of a request."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from uuid import UUID

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from src.config import settings
from src.langfuse_client import flush_langfuse
from src.platform.llm.service import LlmService


@asynccontextmanager
async def llm_connection() -> AsyncGenerator[httpx.AsyncClient, None]:
    async with httpx.AsyncClient() as client:
        yield client


@dataclass(frozen=True)
class Worker:
    engine: AsyncEngine
    sessions: async_sessionmaker[AsyncSession]
    llm: LlmService

    @asynccontextmanager
    async def only_one_on(self, ticket_id: UUID) -> AsyncGenerator[bool, None]:
        """False while another job works on the ticket."""
        # PostgreSQL frees the lock when this connection closes, also if the worker crashes
        async with self.engine.connect() as lock:
            await lock.execution_options(isolation_level="AUTOCOMMIT")
            name = func.hashtextextended(f"ticket:{ticket_id}", 0)
            yield bool(await lock.scalar(select(func.pg_try_advisory_lock(name))))


@asynccontextmanager
async def open_worker() -> AsyncGenerator[Worker, None]:
    # Each task has its own event loop, and a pooled connection belongs to the loop that opened it
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    sessions = async_sessionmaker(engine, expire_on_commit=False, autoflush=False)
    try:
        async with llm_connection() as http:
            yield Worker(engine, sessions, LlmService(sessions, http))
    finally:
        await engine.dispose()
        await asyncio.to_thread(flush_langfuse)
