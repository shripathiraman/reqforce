"""What the steps of every worker job share."""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.users.models import User, UserRole, UserStatus
from src.pipeline.jira.models import JiraTicket
from src.platform.notifications.models import Notification, NotificationType

MAX_TRIES = 3
FIRST_WAIT_SECONDS = 30
RATE_LIMIT_WAIT_SECONDS = 300
UNEXPECTED = "Something went wrong in ReqForce. The log of the worker has the details."


def wait_after(tries: int) -> int | None:
    """Seconds until the next try, or None after the last one."""
    return FIRST_WAIT_SECONDS * 2 ** (tries - 1) if tries < MAX_TRIES else None


def rate_limit_text(reason: str) -> str:
    return f"{reason} ReqForce tries again every 5 minutes."


@dataclass(frozen=True)
class Actor:
    """Whose AI budget pays, and who is notified."""

    id: UUID
    role: str


async def find_actor(db: AsyncSession, user_id: UUID) -> Actor | None:
    """The person who started the job, or an admin if that account is gone."""
    user = await db.scalar(
        select(User)
        .where(
            User.status == UserStatus.ACTIVE,
            (User.id == user_id) | (User.role == UserRole.ADMIN),
        )
        .order_by((User.id == user_id).desc(), User.created_at)
        .limit(1)
    )
    return Actor(user.id, user.role.value) if user else None


def notify(
    db: AsyncSession, actor: Actor, ticket: JiraTicket, kind: NotificationType, title: str, text: str
) -> None:
    db.add(
        Notification(
            user_id=actor.id,
            type=kind,
            title=f"[{ticket.jira_key}] {title}",
            message=text,
            metadata_={"ticketId": str(ticket.id), "ticketKey": ticket.jira_key},
        )
    )


async def lock_ticket(db: AsyncSession, ticket_id: UUID) -> JiraTicket:
    ticket = await db.scalar(
        select(JiraTicket).where(JiraTicket.id == ticket_id).with_for_update()
    )
    assert ticket is not None  # Nothing deletes tickets
    return ticket
