"""A person's decision on a ticket. The rules are in docs/specs/requirement-review.md."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.service import log_audit_event
from src.audit.tracking import pause
from src.exceptions import BadRequestError
from src.identity.security import CurrentUser
from src.pipeline import lifecycle
from src.pipeline.generator.jobs import ensure_job, send_generation
from src.pipeline.jira.models import JiraTicket
from src.pipeline.steps import find_actor, notify
from src.platform.notifications.models import NotificationType
from src.workspace.hitl.models import HitlReview, HitlReviewDecision, HitlReviewStatus
from src.workspace.hitl.reviews import new_review, pending_review
from src.workspace.hitl.schemas import DecisionRequest

AUDIT_ACTIONS = {
    HitlReviewDecision.APPROVED: AuditActionType.APPROVE,
    HitlReviewDecision.REJECTED: AuditActionType.REJECT,
    HitlReviewDecision.REQUESTED_CHANGES: AuditActionType.EDIT,
}


async def _ask_for_changes(
    db: AsyncSession, ticket: JiraTicket, review: HitlReview, reason: str
) -> None:
    ticket.last_error = f"Changes requested: {reason}"
    starter = (review.requirement_snapshot or {}).get("requestedBy")
    actor = await find_actor(db, UUID(starter)) if starter else None
    if actor:
        text = f"{reason} The ticket starts again when its text changes in Jira."
        notify(db, actor, ticket, NotificationType.REVIEW_REQUIRED, "Changes requested", text)


async def decide(
    db: AsyncSession,
    ticket: JiraTicket,
    user: CurrentUser,
    dto: DecisionRequest,
    review: HitlReview | None = None,
) -> HitlReview:
    """Decide on the given review, or on the ticket's open one if there is any."""
    await db.refresh(ticket, with_for_update=True)
    if review:
        await db.refresh(review, with_for_update=True)
        if review.status != HitlReviewStatus.PENDING:
            raise BadRequestError(f"This review is {review.status} already. Look at the ticket.")
    # The entry below has the reason too
    pause(db)
    before = ticket.status
    lifecycle.review(ticket, dto.decision)
    review = review or await pending_review(db, ticket.id)
    if review is None:
        review = new_review(ticket, user.user_id, user.user_id)
        db.add(review)
    review.status = HitlReviewStatus.RESOLVED
    review.decision = dto.decision
    review.decision_reason = dto.reason
    review.decided_by = user.user_id
    review.decided_at = datetime.now(UTC)
    if dto.decision == HitlReviewDecision.REQUESTED_CHANGES:
        await _ask_for_changes(db, ticket, review, dto.reason or "")
    if dto.decision == HitlReviewDecision.APPROVED:
        await ensure_job(db, ticket, user.user_id)
    # Commits all of it
    await log_audit_event(
        db,
        user_id=user.user_id,
        user_name=user.name,
        user_role=user.role,
        action_type=AUDIT_ACTIONS[dto.decision],
        entity_type=AuditEntityType.JIRA_TICKET,
        entity_id=str(ticket.id),
        before_snapshot={"status": before},
        after_snapshot={"status": ticket.status, "decision": dto.decision, "reason": dto.reason},
    )
    if dto.decision == HitlReviewDecision.APPROVED:
        await send_generation([ticket.id], user.user_id)
    await db.refresh(review)
    return review
