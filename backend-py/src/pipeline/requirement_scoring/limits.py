"""The company's score limits, which decide where a scored ticket goes."""

from __future__ import annotations

from typing import Self

from pydantic import Field, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.jira.models import JiraTicketStatus
from src.pipeline.jira.schemas import ScoreLabel
from src.pipeline.requirement_scoring.schemas import MAX_SCORE
from src.platform.settings.store import load_value, save_value
from src.schemas import CamelModel

KEY = "score_limits"
LABELS: dict[JiraTicketStatus, ScoreLabel] = {
    JiraTicketStatus.GENERATION_QUEUED: "Ready",
    JiraTicketStatus.REVIEW_REQUIRED: "Needs a person",
    JiraTicketStatus.REJECTED: "Too low",
}


class ScoreLimits(CamelModel):
    """A score between the two goes to a person."""

    rejected_up_to: int = Field(default=3, ge=0, lt=MAX_SCORE)
    ready_from: int = Field(default=8, ge=1, le=MAX_SCORE)

    def label(self, score: int | None, needs_person: bool) -> ScoreLabel:
        """What a score leads to, in the words of the list and the drawer."""
        if score is None:
            return "Unscored"
        return LABELS[self.next_status(score, needs_person)]

    @model_validator(mode="after")
    def _in_order(self) -> Self:
        if self.rejected_up_to >= self.ready_from:
            raise ValueError("Rejected tickets must score lower than ready ones")
        return self

    def next_status(self, score: int, needs_person: bool) -> JiraTicketStatus:
        if needs_person or self.rejected_up_to < score < self.ready_from:
            return JiraTicketStatus.REVIEW_REQUIRED
        if score >= self.ready_from:
            return JiraTicketStatus.GENERATION_QUEUED
        return JiraTicketStatus.REJECTED


async def load_limits(db: AsyncSession) -> ScoreLimits:
    return ScoreLimits.model_validate(await load_value(db, KEY) or {})


async def save_limits(db: AsyncSession, limits: ScoreLimits, user_id: str) -> None:
    """The caller commits."""
    await save_value(db, KEY, limits.model_dump(by_alias=True), user_id, "Score limits")
