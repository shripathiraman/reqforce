"""Open and end reviews. The rules are in docs/specs/requirement-review.md."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.identity.users.models import User, UserRole, UserStatus
from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus
from src.pipeline.steps import Actor, notify
from src.platform.notifications.models import NotificationType
from src.workspace.hitl.models import HitlReview, HitlReviewStatus
from src.workspace.hitl.schemas import Snapshot

# Jira tickets belong to no tenant of their own yet
TENANT = UUID(settings.default_tenant_id)


async def pending_review(db: AsyncSession, ticket_id: UUID) -> HitlReview | None:
    review: HitlReview | None = await db.scalar(
        select(HitlReview)
        .where(
            HitlReview.jira_ticket_id == ticket_id, HitlReview.status == HitlReviewStatus.PENDING
        )
        .order_by(HitlReview.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    return review


async def _reviewer(db: AsyncSession, starter: UUID) -> User | None:
    open_reviews = (
        select(func.count())
        .where(HitlReview.assigned_to == User.id, HitlReview.status == HitlReviewStatus.PENDING)
        .scalar_subquery()
    )
    reviewer: User | None = await db.scalar(
        select(User)
        .where(
            User.status == UserStatus.ACTIVE,
            User.role.in_([UserRole.QA_LEAD, UserRole.ADMIN]),
            func.coalesce(User.tenant_id, TENANT) == TENANT,
        )
        .order_by(
            (User.role == UserRole.QA_LEAD).desc(),
            ((User.role == UserRole.ADMIN) & (User.id == starter)).desc(),
            open_reviews,
            User.created_at,
        )
        .limit(1)
    )
    return reviewer


def why(ticket: JiraTicket) -> str:
    text = f"The requirement scored {ticket.requirement_score_pct}%. A person must decide on it."
    reason = (ticket.requirement_evaluation or {}).get("hitlReason")
    return f"{text} {reason}." if ticket.hitl_required and reason else text


def new_review(ticket: JiraTicket, assigned_to: UUID, starter: UUID) -> HitlReview:
    review = HitlReview(tenant_id=TENANT, jira_ticket_id=ticket.id, assigned_to=assigned_to)
    _describe(review, ticket, starter)
    return review


def _describe(review: HitlReview, ticket: JiraTicket, starter: UUID) -> None:
    parsed = ticket.parsed_fields or {}
    snapshot = Snapshot(
        ticket_key=ticket.jira_key,
        title=parsed.get("title") or ticket.summary,
        description=parsed.get("description") or description_text(ticket.description),
        acceptance_criteria=ticket.acceptance_criteria or [],
        reason=why(ticket),
        improvements=(ticket.requirement_evaluation or {}).get("improvements") or [],
        requested_by=starter,
    )
    review.initial_score = ticket.requirement_score_pct
    review.requirement_snapshot = snapshot.model_dump(mode="json", by_alias=True)


async def open_review(db: AsyncSession, ticket: JiraTicket, starter: UUID) -> None:
    """Ask a person to decide. Lock the ticket first, and commit afterwards."""
    if review := await pending_review(db, ticket.id):
        _describe(review, ticket, starter)
        return
    reviewer = await _reviewer(db, starter)
    if reviewer is None:
        return  # Without a lead or an admin, nobody could decide
    review = new_review(ticket, reviewer.id, starter)
    review.expires_at = datetime.now(UTC) + timedelta(hours=settings.hitl_review_expiry_hours)
    db.add(review)
    await db.flush()
    kind = (
        NotificationType.HITL_REVIEW_REQUIRED
        if ticket.hitl_required
        else NotificationType.REVIEW_REQUIRED
    )
    notify(db, Actor(reviewer.id, reviewer.role.value), ticket, kind, "Review required", why(ticket))


async def end_obsolete_reviews(db: AsyncSession) -> None:
    """End the open reviews of tickets that no longer wait for a person."""
    await db.flush()
    moved_on = select(JiraTicket.id).where(JiraTicket.status != JiraTicketStatus.REVIEW_REQUIRED)
    await db.execute(
        update(HitlReview)
        .where(
            HitlReview.status == HitlReviewStatus.PENDING, HitlReview.jira_ticket_id.in_(moved_on)
        )
        .values(status=HitlReviewStatus.EXPIRED)
    )


async def expire_overdue_reviews(db: AsyncSession) -> int:
    await end_obsolete_reviews(db)
    overdue = await db.execute(
        update(HitlReview)
        .where(HitlReview.status == HitlReviewStatus.PENDING, HitlReview.expires_at < func.now())
        .values(status=HitlReviewStatus.EXPIRED)
        .returning(HitlReview.jira_ticket_id, HitlReview.assigned_to)
    )
    expired = overdue.all()
    for ticket_id, reviewer_id in expired:
        ticket = await db.get(JiraTicket, ticket_id)
        reviewer = await db.get(User, reviewer_id)
        if ticket and reviewer:
            notify(
                db,
                Actor(reviewer.id, reviewer.role.value),
                ticket,
                NotificationType.REVIEW_REQUIRED,
                "Review expired",
                "Nobody decided in time. A QA lead or an admin can still decide on the ticket.",
            )
    await db.commit()
    return len(expired)
