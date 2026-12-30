from __future__ import annotations

from collections.abc import Sequence
from uuid import UUID

from sqlalchemy import DateTime, extract, func, select, type_coerce
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import NotFoundError
from src.identity.security import CurrentUser
from src.workspace.hitl.models import HitlReview, HitlReviewStatus
from src.workspace.hitl.schemas import ReviewStats


async def pending_reviews(db: AsyncSession, user: CurrentUser) -> Sequence[HitlReview]:
    return (
        await db.scalars(
            select(HitlReview)
            .where(
                HitlReview.tenant_id == UUID(user.tenant_id),
                HitlReview.assigned_to == user.user_id,
                HitlReview.status == HitlReviewStatus.PENDING,
            )
            .order_by(HitlReview.created_at.desc())
            .limit(50)
        )
    ).all()


async def all_reviews(
    db: AsyncSession, user: CurrentUser, status: HitlReviewStatus | None
) -> Sequence[HitlReview]:
    query = select(HitlReview).where(HitlReview.tenant_id == UUID(user.tenant_id))
    if status:
        query = query.where(HitlReview.status == status)
    return (await db.scalars(query.order_by(HitlReview.created_at.desc()).limit(100))).all()


async def get_review(db: AsyncSession, user: CurrentUser, review_id: UUID) -> HitlReview:
    review = await db.get(HitlReview, review_id)
    if review is None or review.tenant_id != UUID(user.tenant_id):
        raise NotFoundError("HITL task not found")
    return review


async def review_stats(db: AsyncSession, user: CurrentUser) -> ReviewStats:
    # created_at is UTC without a zone, decided_at has one
    created_at = type_coerce(func.timezone("UTC", HitlReview.created_at), DateTime(timezone=True))
    hours = extract("epoch", HitlReview.decided_at - created_at) / 3600
    resolved = HitlReview.status == HitlReviewStatus.RESOLVED
    counts = (
        await db.execute(
            select(
                func.count().filter(HitlReview.status == HitlReviewStatus.PENDING).label("pending"),
                func.count().filter(resolved).label("resolved"),
                func.count().filter(HitlReview.status == HitlReviewStatus.EXPIRED).label("expired"),
                func.avg(hours).filter(resolved).label("hours"),
            ).where(HitlReview.tenant_id == UUID(user.tenant_id))
        )
    ).one()
    return ReviewStats(
        pending=counts.pending,
        resolved=counts.resolved,
        expired=counts.expired,
        avg_resolution_hours=round(float(counts.hours or 0), 1),
    )
