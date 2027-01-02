"""Score a requirement: first the rules, then a review by the model. See docs/specs/ticket-processing.md."""

from __future__ import annotations

import json
import math
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID
from xml.sax.saxutils import escape

import structlog
from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import ConflictError
from src.identity.security import CurrentUser
from src.langfuse_client import record_trace_score, trace_url
from src.pipeline.generator.jobs import ensure_job, send_generation
from src.pipeline.jira.client import description_text, field_text
from src.pipeline.jira.models import JiraTicket, JiraTicketStatus
from src.pipeline.jira.prompt import element
from src.pipeline.lifecycle import ROUTABLE
from src.pipeline.requirement import requirement_lists
from src.pipeline.requirement_scoring.config import (
    SCORING_PROMPT,
    ScoringConfig,
    about_projects,
    load_project_rules,
    load_scoring_config,
)
from src.pipeline.requirement_scoring.configurable import (
    RULES,
    ScoringRule,
    active_rules,
    describe,
    evaluate_rules,
    not_evaluated,
    percent,
    strategy,
)
from src.pipeline.requirement_scoring.draft import Requirement, proposal_text, read_draft
from src.pipeline.requirement_scoring.limits import ScoreLimits, load_limits
from src.pipeline.requirement_scoring.models import RequirementScore
from src.pipeline.requirement_scoring.schemas import (
    MAX_SCORE,
    RequirementEvaluation,
    ScoreRecord,
    ScoreResponse,
    ScoreReview,
)
from src.platform.llm.agent import UNTRUSTED_INPUT, Agent, provenance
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
# The rules count, and only the model can tell that what they counted is of no use
LOWEST_ADJUSTMENT, HIGHEST_ADJUSTMENT = -2, 1
# In the message and not in the system prompt, so that an edited scoring prompt keeps it
REWRITE_BY_THE_CHECKS = (
    "In revisedStory, meet every missed check, the must-have ones first, and keep every met "
    "check met. Write revisedStory if any check is missed. Never invent a fact to meet a check: "
    "put [to confirm] after it. Do not add words only to pass a check."
)


logger = structlog.get_logger(__name__)


@dataclass(frozen=True)
class Score:
    evaluation: RequirementEvaluation
    next_status: JiraTicketStatus
    # For the history: the checks, the text about the projects and what the ticket said
    scored_with: dict[str, Any]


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


def _requirement(ticket: JiraTicket, draft: str | None = None) -> Requirement:
    """The ticket's own, or what a draft of it says."""
    stored = Requirement(description_text(ticket.description), *requirement_lists(ticket))
    return stored if draft is None else read_draft(draft, stored)


def _checks(rules: list[ScoringRule]) -> Any:
    return RULES.dump_python(active_rules(rules), mode="json", by_alias=True, exclude_none=True)


def _scored_with(
    ticket: JiraTicket, requirement: Requirement, config: ScoringConfig
) -> dict[str, Any]:
    return {
        "checks": _checks(config.rules),
        "aboutProjects": config.about,
        "ticket": {
            "title": ticket.summary,
            "description": requirement.description,
            "acceptanceCriteria": requirement.criteria,
            "constraints": requirement.constraints,
            "storyPoints": ticket.story_points,
            "priority": ticket.priority,
            "labels": ticket.labels,
            "sprint": (ticket.custom_fields or {}).get("sprint"),
        },
    }


def _apply_rules(
    ticket: JiraTicket, requirement: Requirement, config: ScoringConfig
) -> RequirementEvaluation:
    evaluation = evaluate_rules(
        config.rules,
        ticket.summary,
        requirement.description,
        requirement.criteria,
        requirement.constraints,
    )
    evaluation.rule_set = config.rule_set
    return evaluation


def _check_lines(checks: list[ScoringRule], rules: RequirementEvaluation) -> list[str]:
    """Missed must-haves first, then the other missed checks, then the met ones."""
    # `evaluate_rules` gives one result for each active rule, in the same order
    results = zip(active_rules(checks), rules.checks or [], strict=True)
    return [
        f"- {'met' if result.met else 'MISSED'}{', must have' if result.must_have else ''}: "
        f"{rule.name} ({describe(rule)})"
        for rule, result in sorted(results, key=lambda r: (r[1].met, not r[1].must_have))
    ]


def _review_prompt(
    ticket: JiraTicket,
    requirement: Requirement,
    rules: RequirementEvaluation,
    checks: list[ScoringRule],
) -> str:
    context: dict[str, Any] = {
        "story_points": ticket.story_points,
        "priority": ticket.priority,
        "labels": ticket.labels,
        "sprint": (ticket.custom_fields or {}).get("sprint"),
        "constraints": requirement.constraints,
    }
    primary = [
        *element("description", requirement.description or "Not provided"),
        *element("acceptance_criteria", requirement.criteria),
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
        "Quality checks:",
        *_check_lines(checks, rules),
        "",
        REWRITE_BY_THE_CHECKS,
        "",
        "Does the quality of the story justify this score?",
    ]
    return "\n".join(lines)


def _reasons(*reasons: str | None) -> str:
    return ". ".join(reason for reason in reasons if reason)


def _combine(
    rules: RequirementEvaluation, review: ScoreReview | None, config: ScoringConfig
) -> RequirementEvaluation:
    """The rules and the review stay visible next to the final score."""
    if review is None:
        reason = (
            "The AI did not answer in the expected format, "
            "so this is the score of the rules alone"
        )
        return rules.model_copy(
            update={"hitl_required": True, "hitl_reason": _reasons(rules.hitl_reason, reason)}
        )
    limit = config.confidence_limit
    sure = review.confidence >= limit
    adjustment = _round(review.adjustment, down=review.adjustment < 0) if sure else 0
    adjustment = max(LOWEST_ADJUSTMENT, min(HIGHEST_ADJUSTMENT, adjustment))
    base = rules.total_score
    total = base
    if sure:
        total = max(0, min(MAX_SCORE, base + adjustment))
    return rules.model_copy(
        update={
            "total_score": total,
            "total_pct": percent(total),
            "llm_adjustment": adjustment,
            "confidence": review.confidence,
            "llm_analysis": review.reasoning,
            "improvements": review.improvements or rules.improvements,
            "improvement_strategy": strategy(total),
            "revised_story_proposal": proposal_text(review.revised_story),
            "hitl_required": not sure or bool(rules.hitl_required),
            "hitl_reason": rules.hitl_reason
            if sure
            else _reasons(
                rules.hitl_reason,
                f"The AI's confidence is {review.confidence:g}%, below the limit of {limit}%, "
                "so this is the score of the rules alone",
            ),
        }
    )


async def rate(
    db: AsyncSession,
    llm: LlmService,
    call: LlmCall,
    ticket: JiraTicket,
    *,
    draft: str | None = None,
    job_id: str | None = None,
) -> Score:
    """Score without saving. A `draft` stands in for what the ticket says."""
    config = await load_scoring_config(db, ticket.project_id)
    # Ends the read transaction, so that none stays open while the model answers
    await db.commit()
    requirement = _requirement(ticket, draft)
    rules = _apply_rules(ticket, requirement, config)
    prompt = config.prompt

    review: ScoreReview | None = None
    result: LlmResult | None = None
    try:
        review, result = await llm.complete_structured(
            call,
            f"{prompt.text}\n\n{UNTRUSTED_INPUT}",
            _review_prompt(ticket, requirement, rules, config.rules),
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
        rules=config.version,
    )
    status = config.limits.next_status(evaluation.total_score, bool(evaluation.hitl_required))
    return Score(evaluation, status, _scored_with(ticket, requirement, config))


def save_score(db: AsyncSession, ticket: JiraTicket, score: Score) -> None:
    evaluation = score.evaluation
    if ticket.requirement_score is not None:
        ticket.requirement_score_version += 1
    ticket.requirement_score = evaluation.total_score
    ticket.requirement_score_pct = evaluation.total_pct
    ticket.requirement_evaluation = evaluation.model_dump(
        mode="json", by_alias=True, exclude_none=True
    )
    ticket.requirement_scored_at = datetime.now(UTC)
    ticket.hitl_required = bool(evaluation.hitl_required)
    db.add(
        RequirementScore(
            ticket_id=ticket.id,
            score=evaluation.total_score,
            evaluation=ticket.requirement_evaluation,
            scored_with=score.scored_with,
            scored_at=ticket.requirement_scored_at,
        )
    )
    if evaluation.langfuse_trace_id:
        record_trace_score(
            evaluation.langfuse_trace_id, "requirement_score_pct", evaluation.total_pct
        )


def route(db: AsyncSession, ticket: JiraTicket, score: Score) -> bool:
    """Save the score. A parsed ticket also moves to its next step, which returns True."""
    moves = bool(ticket.parsed_fields) and ticket.status in ROUTABLE
    score.evaluation.auto_generate_triggered = (
        moves and score.next_status == JiraTicketStatus.GENERATION_QUEUED
    )
    save_score(db, ticket, score)
    if moves:
        ticket.status = score.next_status
    return moves


async def apply(db: AsyncSession, ticket: JiraTicket, score: Score, user_id: UUID) -> bool:
    """`route`, with what the next step needs. Lock the ticket first, and commit afterwards."""
    moved = route(db, ticket, score)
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
        requirement = _requirement(ticket)
        score = Score(
            _apply_rules(ticket, requirement, config),
            ticket.status,
            _scored_with(ticket, requirement, config),
        )
    await db.refresh(ticket, with_for_update=True)
    await apply(db, ticket, score, user.user_id)
    queued = ticket.status == JiraTicketStatus.GENERATION_QUEUED
    await db.commit()
    if queued:
        await send_generation([ticket.id], user.user_id)
    await db.refresh(ticket)
    return stored_score(ticket, await load_limits(db))


async def score_history(db: AsyncSession, ticket_id: UUID) -> list[ScoreRecord]:
    rows = await db.scalars(
        select(RequirementScore)
        .where(RequirementScore.ticket_id == ticket_id)
        .order_by(RequirementScore.scored_at.desc())
    )
    return [
        ScoreRecord(
            requirement_score=row.score,
            requirement_scored_at=row.scored_at,
            requirement_evaluation=RequirementEvaluation.model_validate(row.evaluation),
            scored_with=row.scored_with,
        )
        for row in rows
    ]


async def outdated_because(db: AsyncSession, ticket: JiraTicket) -> list[Literal["rules", "ticket"]]:
    """Whether the checks, the rule set's text or the ticket's text differ from the last score.

    A score from before the history has nothing to compare with.
    """
    scored_with = await db.scalar(
        select(RequirementScore.scored_with)
        .where(RequirementScore.ticket_id == ticket.id)
        .order_by(RequirementScore.scored_at.desc())
        .limit(1)
    )
    if scored_with is None or ticket.requirement_score is None:
        return []
    reasons: list[Literal["rules", "ticket"]] = []
    try:
        project = await load_project_rules(db, ticket.project_id)
    except ConflictError:
        # Rules that cannot be read must not stop the ticket from being shown
        logger.warning("score_not_compared", ticket_id=str(ticket.id), exc_info=True)
    else:
        now = _checks(project.rules), about_projects(project.chain)
        if now != (scored_with["checks"], scored_with["aboutProjects"]):
            reasons.append("rules")
    requirement = _requirement(ticket)
    # Story points, priority and the like also reach the AI, but do not make a score old
    text = {
        "title": ticket.summary,
        "description": requirement.description,
        "acceptanceCriteria": requirement.criteria,
        "constraints": requirement.constraints,
    }
    if any(scored_with["ticket"][key] != value for key, value in text.items()):
        reasons.append("ticket")
    return reasons


async def visible_ids(
    db: AsyncSession, ticket_ids: Iterable[UUID], visible: ColumnElement[bool]
) -> list[UUID]:
    return list(await db.scalars(select(JiraTicket.id).where(JiraTicket.id.in_(ticket_ids), visible)))


async def simulate_score(
    db: AsyncSession, llm: LlmService, ticket: JiraTicket, draft: str, user: CurrentUser
) -> ScoreResponse:
    call = score_call(user.user_id, user.role, ticket.id)
    try:
        evaluation = (await rate(db, llm, call, ticket, draft=draft)).evaluation
    except LlmNotConfiguredError:
        config = await load_scoring_config(db, ticket.project_id)
        evaluation = _apply_rules(ticket, _requirement(ticket, draft), config)
    evaluation.langfuse_trace_url = trace_url(evaluation.langfuse_trace_id)
    return ScoreResponse(
        ticket_id=ticket.id,
        requirement_score=evaluation.total_score,
        requirement_score_pct=evaluation.total_pct,
        requirement_score_label=(await load_limits(db)).label(
            evaluation.total_score, bool(evaluation.hitl_required)
        ),
        requirement_scored_at=datetime.now(UTC),
        requirement_evaluation=evaluation,
    )


def stored_score(ticket: JiraTicket, limits: ScoreLimits) -> ScoreResponse:
    evaluation = ticket.readable_evaluation
    return ScoreResponse(
        ticket_id=ticket.id,
        requirement_score=ticket.requirement_score or 0,
        requirement_score_pct=ticket.requirement_score_pct or 0,
        requirement_score_label=limits.label(
            ticket.requirement_score, bool(ticket.hitl_required)
        ),
        requirement_scored_at=ticket.requirement_scored_at,
        requirement_evaluation=(
            RequirementEvaluation.model_validate(evaluation) if evaluation else not_evaluated()
        ),
    )
