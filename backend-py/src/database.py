from __future__ import annotations

from collections.abc import AsyncGenerator
from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.sql import func

from src.config import settings

engine = create_async_engine(
    settings.database_url,
    echo=settings.db_query_logging,
    pool_size=settings.db_max_connections,
    max_overflow=5,
    pool_pre_ping=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy 2.0 ORM models."""


class TimestampMixin:
    """Standard created_at / updated_at columns matching TypeORM entities."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


class TenantScopedMixin:
    """Tenant column for PostgreSQL Row Level Security (RLS) scoped tables."""

    tenant_id: Mapped[UUID] = mapped_column(
        default=lambda: UUID(settings.default_tenant_id),
        nullable=False,
        index=True,
    )


def new_uuid() -> UUID:
    return uuid4()


async def set_tenant_context(session: AsyncSession, tenant_id: str | None = None) -> None:
    """Set PostgreSQL RLS session variable for tenant isolation within the transaction."""
    resolved_tenant = tenant_id or settings.default_tenant_id
    if session.bind and session.bind.dialect.name == "postgresql":
        await session.execute(
            text("SELECT set_config('app.current_tenant_id', :tenant_id, true)"),
            {"tenant_id": resolved_tenant},
        )


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async DB session with default RLS tenant context."""
    async with AsyncSessionLocal() as session:
        await set_tenant_context(session)
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def check_db_health() -> bool:
    """Verify database connectivity."""
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        return True
    except Exception:
        return False
