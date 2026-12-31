"""Starts, extends and ends sign-in sessions. The rules are in docs/specs/sessions.md."""

from __future__ import annotations

import math
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.sessions.config import session_settings
from src.identity.sessions.models import UserSession
from src.identity.sessions.schemas import SessionLimits
from src.identity.users.models import User, UserStatus


def start_session(db: AsyncSession, user_id: UUID) -> UserSession:
    """The caller commits."""
    now = datetime.now(UTC)
    session = UserSession(user_id=user_id, started_at=now, last_active_at=now)
    db.add(session)
    return session


async def find_open_session(
    db: AsyncSession, session_id: UUID
) -> tuple[UserSession, User] | None:
    """The session and its owner, unless it has ended or the account is blocked."""
    found = (
        await db.execute(
            select(UserSession, User)
            .join(User, User.id == UserSession.user_id)
            .where(UserSession.id == session_id, User.status == UserStatus.ACTIVE)
        )
    ).one_or_none()
    if found is None:
        return None
    session, user = found
    left = limits(session)
    return (session, user) if min(left.idleSecondsLeft, left.secondsLeft) > 0 else None


def limits(session: UserSession) -> SessionLimits:
    now = datetime.now(UTC)
    idle = session.last_active_at + session_settings.idle - now
    maximum = session.started_at + session_settings.maximum - now
    return SessionLimits(
        idleSecondsLeft=math.ceil(idle.total_seconds()),
        secondsLeft=math.ceil(maximum.total_seconds()),
    )


async def record_activity(db: AsyncSession, session: UserSession) -> SessionLimits:
    session.last_active_at = datetime.now(UTC)
    await db.commit()
    return limits(session)


async def end_session(db: AsyncSession, session_id: UUID) -> None:
    """The caller commits."""
    await db.execute(delete(UserSession).where(UserSession.id == session_id))


async def end_all_sessions(db: AsyncSession, user_id: UUID) -> None:
    """Sign a person out everywhere. The caller commits."""
    await db.execute(delete(UserSession).where(UserSession.user_id == user_id))


async def delete_expired_sessions(db: AsyncSession, user_id: UUID) -> None:
    """The caller commits."""
    now = datetime.now(UTC)
    await db.execute(
        delete(UserSession).where(
            UserSession.user_id == user_id,
            or_(
                UserSession.started_at <= now - session_settings.maximum,
                UserSession.last_active_at <= now - session_settings.idle,
            ),
        )
    )
