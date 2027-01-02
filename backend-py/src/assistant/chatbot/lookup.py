"""The data that the assistant can read. Each function applies the rights of the person who asks,
and none changes anything."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.assistant.chatbot.schemas import Question, Topic
from src.identity.security import CurrentUser
from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraTicket
from src.pipeline.jira.schemas import TicketFilters
from src.pipeline.jira.tickets import list_tickets
from src.pipeline.requirement_scoring.limits import ScoreLimits, load_limits
from src.platform.llm.budget import spent_today
from src.workspace.hitl.models import HitlReview, HitlReviewStatus
from src.workspace.test_cases.models import TestCase

TICKET_KEY = re.compile(r"\b[A-Z][A-Z0-9_]*-[0-9]+\b", re.IGNORECASE)
MAX_TICKETS = 3
MAX_FOUND = 10
MAX_TEST_CASES = 30
TEXT_LENGTH = 4000


@dataclass(frozen=True)
class Reader:
    """The person who asks, and the tickets they may see."""

    user: CurrentUser
    visible: ColumnElement[bool]


@dataclass(frozen=True)
class Lookup:
    tool: str
    parameters: dict[str, Any]
    result: dict[str, Any]


def _evaluation(ticket: JiraTicket, limits: ScoreLimits) -> dict[str, Any]:
    if ticket.requirement_score is None:
        return {"score": "Not scored yet"}
    stored = ticket.readable_evaluation or {}
    score = f"{ticket.requirement_score} of 9"
    if ticket.requirement_score_pct is not None:
        score += f" ({ticket.requirement_score_pct}%), {limits.label(ticket.requirement_score, bool(ticket.hitl_required))}"
    return {
        "score": score,
        "suggestedImprovements": stored.get("improvements"),
        "whyAPersonMustDecide": stored.get("hitlReason"),
    }


async def _ticket(db: AsyncSession, reader: Reader, key: str) -> Lookup:
    parameters = {"key": key}
    ticket = await db.scalar(select(JiraTicket).where(JiraTicket.jira_key == key, reader.visible))
    if ticket is None:
        reason = "Qyntra does not have this ticket, or this person may not see it"
        return Lookup("get_ticket", parameters, {"key": key, "found": False, "reason": reason})
    where = TestCase.ticket_id == ticket.id
    total = await db.scalar(select(func.count()).select_from(TestCase).where(where))
    cases = await db.scalars(
        select(TestCase).where(where).order_by(TestCase.test_case_id).limit(MAX_TEST_CASES)
    )
    result = {
        "key": key,
        "found": True,
        "summary": ticket.summary,
        "status": ticket.status.value,
        "whyItStopped": ticket.last_error,
        "jiraStatus": ticket.jira_status,
        "priority": ticket.priority,
        "assignee": ticket.assignee,
        "labels": ticket.labels,
        "module": ticket.module,
        "storyPoints": ticket.story_points,
        "description": description_text(ticket.description)[:TEXT_LENGTH],
        "acceptanceCriteria": ticket.acceptance_criteria,
        **_evaluation(ticket, await load_limits(db)),
        "testCaseCount": total,
        "testCases": [
            {
                "number": case.test_case_id,
                "title": case.title,
                "type": case.type.value,
                "priority": case.priority.value,
                "status": case.status.value,
            }
            for case in cases
        ],
    }
    return Lookup("get_ticket", parameters, {k: v for k, v in result.items() if v is not None})


async def _search(db: AsyncSession, reader: Reader, question: Question) -> Lookup:
    filters = TicketFilters(
        search=question.search or None, status=question.status, page_size=MAX_FOUND
    )
    found = await list_tickets(db, reader.visible, filters)
    return Lookup(
        "search_tickets",
        {"search": question.search, "status": question.status and question.status.value},
        {
            "total": found.pagination.total,
            "newest": [
                {
                    "key": t.jira_key,
                    "summary": t.summary,
                    "status": t.status,
                    "priority": t.priority,
                }
                for t in found.data
            ],
        },
    )


async def _numbers(db: AsyncSession, reader: Reader, topic: Topic) -> Lookup:
    tickets = select(JiraTicket.id).where(reader.visible)
    result: dict[str, Any]
    if topic == "budget":
        spent, limit = await spent_today(db, reader.user.user_id, reader.user.role)
        result = {"spentTodayEur": round(spent, 4), "dailyLimitEur": limit}
    elif topic == "reviews":
        waiting = select(func.count(HitlReview.id)).where(
            HitlReview.status == HitlReviewStatus.PENDING, HitlReview.jira_ticket_id.in_(tickets)
        )
        result = {"open": await db.scalar(waiting)}
    else:
        if topic == "tickets":
            query = select(JiraTicket.status, func.count()).where(reader.visible)
            rows = await db.execute(query.group_by(JiraTicket.status))
            counts = {status.value: count for status, count in rows}
        else:
            cases = select(TestCase.status, func.count()).where(TestCase.ticket_id.in_(tickets))
            case_rows = await db.execute(cases.group_by(TestCase.status))
            counts = {status.value: count for status, count in case_rows}
        result = {"total": sum(counts.values()), "byStatus": counts}
    return Lookup(f"count_{topic}" if topic != "budget" else "get_budget", {}, result)


async def look_up(db: AsyncSession, reader: Reader, question: Question, text: str) -> list[Lookup]:
    """Everything that the question needs. `text` can name tickets that the model overlooked."""
    named = [*TICKET_KEY.findall(text), *question.ticket_keys]
    keys = list(dict.fromkeys(key.upper() for key in named))[:MAX_TICKETS]
    found = [await _ticket(db, reader, key) for key in keys]
    if question.search or question.status:
        found.append(await _search(db, reader, question))
    return [
        *found,
        *[await _numbers(db, reader, topic) for topic in dict.fromkeys(question.topics)],
    ]
