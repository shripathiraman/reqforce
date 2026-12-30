"""Score a requirement: first the rules, then a review by the model. See docs/specs/ticket-processing.md."""

from __future__ import annotations

import json
import math
from collections.abc import Iterable
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from typing import Any
from uuid import UUID
from xml.sax.saxutils import escape

from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.security import CurrentUser
from src.pipeline.generator.jobs import ensure_job, send_generation
from src.pipeline.jira.client import description_text, field_text
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus, requirement_score_label
from src.pipeline.jira.prompt import element
from src.pipeline.lifecycle import ROUTABLE
from src.pipeline.requirement_scoring.config import (
    SCORING_PROMPT,
    ScoringConfig,
    load_scoring_config,
)
from src.pipeline.requirement_scoring.configurable import evaluate_rules
from src.pipeline.requirement_scoring.rules import (
    MAX_SCORE,
    RULES_VERSION,
    evaluate,
    not_evaluated,
    percent,
    strategy,
)
from src.pipeline.requirement_scoring.schemas import (
    RequirementEvaluation,
    RevisedStory,
    ScoreResponse,
    ScoreReview,
)
from src.platform.llm.agent import UNTRUSTED_INPUT, Agent, load_prompt, provenance
from src.platform.llm.errors import LlmNotConfiguredError, LlmUnavailableError
from src.platform.llm.service import LlmCall, LlmResult, LlmService
from src.platform.token_usage.models import TokenUsageActionType, TokenUsageRelatedEntityType
from src.workspace.hitl.reviews import end_obsolete_reviews, open_review

SCORER = Agent(
    id="requirement-scorer",
    version="2",
    workflow="requirementScoring",
    prompt_name=SCORING_PROMPT,
)
CONFIDENCE_LIMIT = 70
# The rules count, and only the model can tell that what they counted is of no use
LOWEST_ADJUSTMENT, HIGHEST_ADJUSTMENT = -3, 1


@dataclass(frozen=True)
class Score:
    evaluation: RequirementEvaluation
    next_status: JiraTicketStatus


def requirement_lists(ticket: JiraTicket) -> tuple[list[str], list[str]]:
    """Acceptance criteria and constraints."""
    constraints = (ticket.parsed_fields or {}).get("constraints")
    return _texts(ticket.acceptance_criteria), _texts(constraints)


def _texts(value: Any) -> list[str]:
    """Criteria are a list, or text with one on each line."""
    if isinstance(value, str):
        return value.splitlines()
    return [str(item) for item in value] if isinstance(value, list) else []


def _round(value: float, *, down: bool = False) -> int:
    """Python's `round` would turn both 6.5 and 5.5 into 6."""
    return math.ceil(value - 0.5) if down else math.floor(value + 0.5)


def score_call(user_id: UUID, role: str, ticket_id: UUID) -> LlmCall:
    return LlmCall(
        user_id=user_id,
        role=role,
        workflow=SCORER.workflow,
        action=TokenUsageActionType.REQUIREMENT_SCORING,
        entity_type=TokenUsageRelatedEntityType.TICKET,
        entity_id=ticket_id,
    )


def _apply_rules(
    ticket: JiraTicket, description: str, config: ScoringConfig | None
) -> RequirementEvaluation:
    criteria, constraints = requirement_lists(ticket)
    if config:
        return evaluate_rules(config.rules, ticket.summary, description, criteria, constraints)
    return evaluate(ticket.summary, description, criteria, constraints)


def _review_prompt(ticket: JiraTicket, description: str, rules: RequirementEvaluation) -> str:
    context: dict[str, Any] = {
        "story_points": ticket.story_points,
        "priority": ticket.priority,
        "labels": ticket.labels,
        "sprint": (ticket.custom_fields or {}).get("sprint"),
        "constraints": (ticket.parsed_fields or {}).get("constraints"),
    }
    primary = [
        *element("description", description or "Not provided"),
        *element("acceptance_criteria", _texts(ticket.acceptance_criteria)),
    ]
    lines = [
        f"Rule engine score: {rules.rules_score}/{MAX_SCORE}",
        "",
        "<ticket>",
        f"  <key>{escape(ticket.jira_key)}</key>",
        f"  <summary>{escape(ticket.summary)}</summary>",
        "  <primary_fields>",
        *(f"    {line}" for line in primary),
        "  </primary_fields>",
        "  <context_fields>",
        *(f"    {line}" for k, v in context.items() if field_text(v) for line in element(k, v)),
        "  </context_fields>",
        "</ticket>",
        "",
        "Breakdown:",
        json.dumps(rules.breakdown.model_dump(by_alias=True), indent=2, ensure_ascii=False),
        "",
        "Improvements that the rules suggest:",
        *(f"{i}. {text}" for i, text in enumerate(rules.improvements, 1)),
        "",
        "Does the quality of the story justify this score?",
    ]
    return "\n".join(lines)


def _proposal(story: RevisedStory | None) -> str:
    if story is None:
        return ""
    criteria = "\n".join(f"{i}. {text}" for i, text in enumerate(story.acceptance_criteria, 1))
    constraints = "\n".join(f"- {text}" for text in story.constraints)
    parts = (
        story.title and f"Title: {story.title}",
        story.business_value and f"Business Value: {story.business_value}",
        criteria and f"Acceptance Criteria:\n{criteria}",
        constraints and f"Constraints:\n{constraints}",
    )
    return "\n\n".join(part for part in parts if part)


def _combine(
    rules: RequirementEvaluation, review: ScoreReview | None, config: ScoringConfig | None
) -> RequirementEvaluation:
    """The rules and the review stay visible next to the final score."""
    if review is None:
        return rules.model_copy(
            update={
                "hitl_required": True,
                "hitl_reason": "The AI did not answer in the expected format, "
                "so this is the score of the rules alone",
            }
        )
    limit = config.confidence_limit if config else CONFIDENCE_LIMIT
    sure = review.confidence >= limit
    adjustment = _round(review.adjustment, down=review.adjustment < 0) if sure else 0
    adjustment = max(LOWEST_ADJUSTMENT, min(HIGHEST_ADJUSTMENT, adjustment))
    base = rules.total_score
    total = base
    if sure:
        rule_weight, llm_weight = (config.rule_weight, config.llm_weight) if config else (0.5, 0.5)
        weighted = base * rule_weight + (base + adjustment) * llm_weight
        # Half goes the way of the adjustment. Otherwise -1 would be lost at equal weights.
        total = _round(weighted, down=adjustment < 0)
        total = max(0, min(MAX_SCORE, total))
    return rules.model_copy(
        update={
            "total_score": total,
            "total_pct": percent(total),
            "llm_adjustment": adjustment,
            "confidence": review.confidence,
            "llm_analysis": review.reasoning,
            "improvements": review.improvements or rules.improvements,
            "improvement_strategy": strategy(total),
            "revised_story_proposal": _proposal(review.revised_story),
            "hitl_required": not sure,
            "hitl_reason": None
            if sure
            else f"The AI's confidence is {review.confidence:g}%, below the limit of {limit}%, "
            "so this is the score of the rules alone",
        }
    )


def _next_status(
    evaluation: RequirementEvaluation, config: ScoringConfig | None
) -> JiraTicketStatus:
    if evaluation.hitl_required:
        return JiraTicketStatus.REVIEW_REQUIRED
    if config:
        generate = evaluation.total_score > config.refinement
        review = evaluation.total_score > config.blocker
    else:
        generate, review = evaluation.total_pct >= 80, evaluation.total_pct >= 60
    if generate:
        return JiraTicketStatus.GENERATION_QUEUED
    return JiraTicketStatus.REVIEW_REQUIRED if review else JiraTicketStatus.REJECTED


async def rate(
    db: AsyncSession,
    llm: LlmService,
    call: LlmCall,
    ticket: JiraTicket,
    *,
    description: str | None = None,
    job_id: str | None = None,
) -> Score:
    """Score without saving. `description` stands in for the ticket's own."""
    config = await load_scoring_config(db, ticket.project_id)
    # Ends the read transaction, so that none stays open while the model answers
    await db.commit()
    text = description_text(ticket.description) if description is None else description
    rules = _apply_rules(ticket, text, config)
    prompt = config.prompt if config else await load_prompt(SCORER.prompt_name)
    if config:
        call = replace(call, model=config.llm_model, max_tokens=config.llm_max_tokens)

    review: ScoreReview | None = None
    result: LlmResult | None = None
    try:
        review, result = await llm.complete_structured(
            call,
            f"{prompt.text}\n\n{UNTRUSTED_INPUT}",
            _review_prompt(ticket, text, rules),
            ScoreReview,
        )
    except LlmUnavailableError as error:
        if not error.answered:
            raise
    evaluation = _combine(rules, review, config)
    evaluation.langfuse_trace_id = result.trace_id if result else None
    evaluation.provenance = provenance(
        SCORER,
        prompt,
        result,
        issue_key=ticket.jira_key,
        issue_updated_at=ticket.jira_updated_at,
        job_id=job_id,
        rules=config.version if config else f"built-in {RULES_VERSION}",
    )
    return Score(evaluation, _next_status(evaluation, config))


def save_score(ticket: JiraTicket, evaluation: RequirementEvaluation) -> None:
    if ticket.requirement_score is not None:
        ticket.requirement_score_version += 1
    ticket.requirement_score = evaluation.total_score
    ticket.requirement_score_pct = evaluation.total_pct
    ticket.requirement_evaluation = evaluation.model_dump(
        mode="json", by_alias=True, exclude_none=True
    )
    ticket.requirement_scored_at = datetime.now(UTC)
    ticket.hitl_required = bool(evaluation.hitl_required)


def route(ticket: JiraTicket, score: Score) -> bool:
    """Save the score. A parsed ticket also moves to its next step, which returns True."""
    moves = bool(ticket.parsed_fields) and ticket.status in ROUTABLE
    score.evaluation.auto_generate_triggered = (
        moves and score.next_status == JiraTicketStatus.GENERATION_QUEUED
    )
    save_score(ticket, score.evaluation)
    if moves:
        ticket.status = score.next_status
    return moves


async def apply(db: AsyncSession, ticket: JiraTicket, score: Score, user_id: UUID) -> bool:
    """`route`, with what the next step needs. Lock the ticket first, and commit afterwards."""
    moved = route(ticket, score)
    if ticket.status == JiraTicketStatus.GENERATION_QUEUED:
        await ensure_job(db, ticket, user_id)
    if moved:
        await end_obsolete_reviews(db)
        if ticket.status == JiraTicketStatus.REVIEW_REQUIRED:
            await open_review(db, ticket, user_id)
    return moved


async def score_ticket(
    db: AsyncSession, llm: LlmService, ticket: JiraTicket, user: CurrentUser
) -> ScoreResponse:
    call = score_call(user.user_id, user.role, ticket.id)
    try:
        score = await rate(db, llm, call, ticket)
    except LlmNotConfiguredError:
        config = await load_scoring_config(db, ticket.project_id)
        rules = _apply_rules(ticket, description_text(ticket.description), config)
        score = Score(rules, ticket.status)
    await db.refresh(ticket, with_for_update=True)
    await apply(db, ticket, score, user.user_id)
    queued = ticket.status == JiraTicketStatus.GENERATION_QUEUED
    await db.commit()
    if queued:
        await send_generation([ticket.id], user.user_id)
    await db.refresh(ticket)
    return stored_score(ticket)


async def visible_ids(
    db: AsyncSession, ticket_ids: Iterable[UUID], visible: ColumnElement[bool]
) -> list[UUID]:
    return list(await db.scalars(select(JiraTicket.id).where(JiraTicket.id.in_(ticket_ids), visible)))


async def simulate_score(
    db: AsyncSession, llm: LlmService, ticket: JiraTicket, description: str, user: CurrentUser
) -> ScoreResponse:
    call = score_call(user.user_id, user.role, ticket.id)
    try:
        evaluation = (await rate(db, llm, call, ticket, description=description)).evaluation
    except LlmNotConfiguredError:
        config = await load_scoring_config(db, ticket.project_id)
        evaluation = _apply_rules(ticket, description, config)
    return ScoreResponse(
        ticket_id=ticket.id,
        requirement_score=evaluation.total_score,
        requirement_score_pct=evaluation.total_pct,
        requirement_score_label=requirement_score_label(
            evaluation.total_score, evaluation.total_pct
        ),
        requirement_scored_at=datetime.now(UTC),
        requirement_evaluation=evaluation,
    )


def stored_score(ticket: JiraTicket) -> ScoreResponse:
    evaluation = ticket.readable_evaluation
    return ScoreResponse(
        ticket_id=ticket.id,
        requirement_score=ticket.requirement_score or 0,
        requirement_score_pct=ticket.requirement_score_pct or 0,
        requirement_score_label=ticket.requirement_score_label,
        requirement_scored_at=ticket.requirement_scored_at,
        requirement_evaluation=(
            RequirementEvaluation.model_validate(evaluation) if evaluation else not_evaluated()
        ),
    )
