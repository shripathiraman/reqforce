"""The steps of one job. The rules are in docs/specs/ticket-processing.md."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import AppException
from src.identity.users.models import User, UserRole, UserStatus
from src.pipeline.jira.models import JiraProject, JiraTicket, JiraTicketStatus
from src.pipeline.lifecycle import ROUTABLE
from src.pipeline.parser import service as parser
from src.pipeline.requirement_scoring import service as scoring
from src.pipeline.worker import Worker
from src.platform.llm.errors import (
    LlmBudgetExceededError,
    LlmNotConfiguredError,
    LlmUnavailableError,
)
from src.platform.llm.service import LlmCall
from src.platform.notifications.models import Notification, NotificationType
from src.platform.token_usage.models import TokenUsageActionType, TokenUsageRelatedEntityType

logger = structlog.get_logger(__name__)

MAX_TRIES = 3
FIRST_WAIT_SECONDS = 30
RATE_LIMIT_WAIT_SECONDS = 300
WAITING_TO_PARSE = {JiraTicketStatus.READY_FOR_PARSING, JiraTicketStatus.PARSING}
Step = Literal["parse", "score"]


@dataclass(frozen=True)
class Actor:
    """Whose AI budget pays, and who is notified."""

    id: UUID
    role: str


async def _actor(db: AsyncSession, user_id: UUID) -> Actor | None:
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


def _notify(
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


async def _locked(db: AsyncSession, ticket_id: UUID) -> JiraTicket:
    ticket = await db.scalar(
        select(JiraTicket).where(JiraTicket.id == ticket_id).with_for_update()
    )
    assert ticket is not None  # Nothing deletes tickets
    return ticket


async def _parse(worker: Worker, ticket: JiraTicket, actor: Actor, job_id: str | None) -> bool:
    """True when the ticket can be scored."""
    async with worker.sessions() as db:
        project = await db.get(JiraProject, ticket.project_id)
        current = await _locked(db, ticket.id)
        if current.status not in WAITING_TO_PARSE:
            return False
        reason = parser.skip_reason(current, project)
        current.status = JiraTicketStatus.SKIPPED if reason else JiraTicketStatus.PARSING
        current.last_error = f"Skipped: {reason}" if reason else None
        await db.commit()
        if reason:
            return False

    call = LlmCall(
        user_id=actor.id,
        role=actor.role,
        workflow=parser.PARSER.workflow,
        action=TokenUsageActionType.PARSING,
        entity_type=TokenUsageRelatedEntityType.TICKET,
        entity_id=ticket.id,
    )
    requirement = await parser.parse(worker.llm, call, current, project, job_id)

    async with worker.sessions() as db:
        latest = await _locked(db, ticket.id)
        if not _unchanged(latest, current, JiraTicketStatus.PARSING):
            return False
        latest.parsed_fields = requirement.model_dump(mode="json", by_alias=True)
        latest.parsed_at = requirement.provenance.finished_at
        latest.module = requirement.module
        latest.acceptance_criteria = requirement.acceptance_criteria
        latest.status = JiraTicketStatus.SCORING
        await db.commit()
    return True


def _unchanged(latest: JiraTicket, before: JiraTicket, status: JiraTicketStatus) -> bool:
    """False if someone cancelled or restarted the ticket, or Jira changed it, in the meantime."""
    return (latest.status, latest.content_changed_at) == (status, before.content_changed_at)


async def _score(worker: Worker, ticket_id: UUID, actor: Actor, job_id: str | None) -> None:
    async with worker.sessions() as db:
        ticket = await db.get(JiraTicket, ticket_id)
        assert ticket is not None
        call = scoring.score_call(actor.id, actor.role, ticket_id)
        score = await scoring.rate(db, worker.llm, call, ticket, job_id=job_id)

    async with worker.sessions() as db:
        latest = await _locked(db, ticket_id)
        if not _unchanged(latest, ticket, ticket.status):
            return
        scoring.save_score(latest, score.evaluation)
        if latest.status in ROUTABLE and latest.parsed_fields:
            latest.status = score.next_status
            latest.last_error = None
            _announce(db, actor, latest)
        await db.commit()


def _announce(db: AsyncSession, actor: Actor, ticket: JiraTicket) -> None:
    pct = ticket.requirement_score_pct
    if ticket.status == JiraTicketStatus.REJECTED:
        text = f"The requirement scored {pct}%, which is too low to generate test cases."
        _notify(db, actor, ticket, NotificationType.TICKET_REJECTED, "Ticket rejected", text)
    elif ticket.status == JiraTicketStatus.REVIEW_REQUIRED:
        reason = (ticket.requirement_evaluation or {}).get("hitlReason")
        text = f"The requirement scored {pct}%. A person must decide on it."
        kind = NotificationType.REVIEW_REQUIRED
        if ticket.hitl_required:
            kind, text = NotificationType.HITL_REVIEW_REQUIRED, f"{text} {reason}."
        _notify(db, actor, ticket, kind, "Review required", text)


async def _record_failure(
    worker: Worker, ticket_id: UUID, step: Step, actor: Actor, reason: str
) -> int | None:
    """Count the try. Returns the seconds until the next one, if there is one."""
    async with worker.sessions() as db:
        ticket = await _locked(db, ticket_id)
        busy = JiraTicketStatus.PARSING if step == "parse" else JiraTicketStatus.SCORING
        if ticket.status != busy:
            # A ticket that is only scored again keeps its status and its score
            if step == "score" and ticket.status in ROUTABLE:
                ticket.last_error = reason
                await db.commit()
            return None
        counter = "parse_retry_count" if step == "parse" else "score_retry_count"
        tries = getattr(ticket, counter) + 1
        setattr(ticket, counter, tries)
        ticket.last_error = reason
        if tries >= MAX_TRIES:
            ticket.status = JiraTicketStatus.NEEDS_FIX
            kind, title = (
                (NotificationType.PARSING_FAILED, "Parsing failed")
                if step == "parse"
                else (NotificationType.SCORING_FAILED, "Scoring failed")
            )
            _notify(db, actor, ticket, kind, title, f"Tried {tries} times. {reason}")
        await db.commit()
    return FIRST_WAIT_SECONDS * 2 ** (tries - 1) if tries < MAX_TRIES else None


async def _keep_waiting(worker: Worker, ticket_id: UUID, reason: str) -> None:
    """No AI key or no budget: not the ticket's fault, so a later sync tries again."""
    async with worker.sessions() as db:
        ticket = await _locked(db, ticket_id)
        if ticket.status == JiraTicketStatus.PARSING:
            ticket.status = JiraTicketStatus.READY_FOR_PARSING
        elif ticket.status not in ROUTABLE:
            return
        ticket.last_error = reason
        await db.commit()


async def _wait_for_limit(worker: Worker, ticket_id: UUID, step: Step, reason: str) -> int | None:
    """A provider's rate limit is not a failed try. The job stays alive and tries again."""
    async with worker.sessions() as db:
        ticket = await _locked(db, ticket_id)
        if step == "parse":
            alive = ticket.status == JiraTicketStatus.PARSING
        else:
            alive = ticket.status in ROUTABLE
        if not alive:
            return None
        ticket.last_error = f"{reason} ReqForce tries again every 5 minutes."
        # Also when the reason is the same, so that the next sync does not take the job for lost
        ticket.updated_at = func.now()
        await db.commit()
    return RATE_LIMIT_WAIT_SECONDS


async def _attempt(
    worker: Worker, ticket_id: UUID, step: Step, actor: Actor, work: Callable[[], Awaitable[bool]]
) -> tuple[bool, int | None]:
    """Whether to go on with the next step, and the seconds until this one is tried again."""
    try:
        return await work(), None
    except (LlmNotConfiguredError, LlmBudgetExceededError) as error:
        await _keep_waiting(worker, ticket_id, error.message)
        return False, None
    except LlmUnavailableError as error:
        if error.rate_limited:
            return False, await _wait_for_limit(worker, ticket_id, step, error.message)
        reason = error.message
    except AppException as error:
        reason = error.message
    except Exception:
        # The last stop before Celery. Without a record, the ticket would look busy forever.
        logger.exception("ticket_step_failed", ticket_id=str(ticket_id), step=step)
        reason = "Something went wrong in ReqForce. The log of the worker has the details."
    return False, await _record_failure(worker, ticket_id, step, actor, reason)


async def process(
    worker: Worker, ticket_id: UUID, user_id: UUID, job_id: str | None
) -> int | None:
    async with worker.sessions() as db:
        ticket = await db.get(JiraTicket, ticket_id)
        actor = await _actor(db, user_id)
    if ticket is None or actor is None:
        logger.warning("ticket_job_without_ticket_or_user", ticket_id=str(ticket_id))
        return None

    if ticket.status in WAITING_TO_PARSE:
        go_on, wait = await _attempt(
            worker, ticket_id, "parse", actor, lambda: _parse(worker, ticket, actor, job_id)
        )
        if not go_on:
            return wait
    elif ticket.status != JiraTicketStatus.SCORING:
        return None
    return await _score_step(worker, ticket_id, actor, job_id)


async def _score_step(
    worker: Worker, ticket_id: UUID, actor: Actor, job_id: str | None
) -> int | None:
    async def work() -> bool:
        await _score(worker, ticket_id, actor, job_id)
        return True

    _, wait = await _attempt(worker, ticket_id, "score", actor, work)
    return wait


async def rescore(
    worker: Worker, ticket_id: UUID, user_id: UUID, job_id: str | None
) -> int | None:
    async with worker.sessions() as db:
        actor = await _actor(db, user_id)
    return await _score_step(worker, ticket_id, actor, job_id) if actor else None
