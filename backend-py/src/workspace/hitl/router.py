from __future__ import annotations

from collections.abc import Sequence
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query

from src.dependencies import Db, Lead, User
from src.workspace.hitl import service
from src.workspace.hitl.models import HitlReview, HitlReviewStatus
from src.workspace.hitl.schemas import ReviewResponse, ReviewStats

router = APIRouter(prefix="/hitl", tags=["hitl"])


@router.get("/tasks", response_model=list[ReviewResponse])
async def get_my_tasks(user: User, db: Db) -> Sequence[HitlReview]:
    """The reviews that wait for the signed-in user."""
    return await service.pending_reviews(db, user)


@router.get("/tasks/all", response_model=list[ReviewResponse])
async def get_all_tasks(
    user: Lead,
    db: Db,
    status: Annotated[HitlReviewStatus | None, Query()] = None,
) -> Sequence[HitlReview]:
    return await service.all_reviews(db, user, status)


@router.get("/tasks/{task_id}", response_model=ReviewResponse)
async def get_task_detail(task_id: UUID, user: User, db: Db) -> HitlReview:
    return await service.get_review(db, user, task_id)


@router.get("/stats")
async def get_hitl_stats(user: User, db: Db) -> ReviewStats:
    return await service.review_stats(db, user)
