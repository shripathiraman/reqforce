"""Evaluate saved test cases. The rules are in docs/specs/test-evaluation.md."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.exceptions import BadRequestError
from src.pipeline.evaluation.engine import MODEL, evaluate
from src.pipeline.evaluation.models import EvaluationResult, EvaluationRun, EvaluationRunStatus
from src.pipeline.evaluation.schemas import (
    METRICS,
    EvaluationItemRequest,
    MetricSet,
    TestCasePayload,
    TestStepPayload,
)
from src.pipeline.jira.models import JiraTicket
from src.workspace.test_cases.models import TestCase, TestStep


def _item(
    case: TestCase, steps: list[TestStep], ticket: JiraTicket | None, metric_set: MetricSet
) -> EvaluationItemRequest:
    parsed = (ticket.parsed_fields or {}).get("acceptanceCriteria") if ticket else None
    criteria = parsed or (ticket.acceptance_criteria if ticket else None) or []
    summary, description = (ticket.summary, ticket.description) if ticket else (None, None)
    return EvaluationItemRequest(
        test_case=TestCasePayload(
            test_case_id=case.test_case_id,
            title=case.title,
            tags=case.tags or [],
            expected_result=steps[-1].expected_result if steps else None,
            steps=[
                TestStepPayload(
                    step_number=step.step_number,
                    action=step.action,
                    input_data=step.input_data,
                    expected_result=step.expected_result,
                )
                for step in steps
            ],
        ),
        requirement_text="\n\n".join(filter(None, [summary, description])),
        acceptance_criteria=[str(criterion) for criterion in criteria],
        jira_description=description,
        metric_names=METRICS[metric_set],
    )


async def evaluate_test_cases(
    db: AsyncSession, ids: Sequence[UUID], metric_set: MetricSet, user_id: UUID
) -> EvaluationRun:
    """Compare each test case with its ticket, and save the scores. Commits."""
    wanted = set(ids)
    cases = (await db.scalars(select(TestCase).where(TestCase.id.in_(wanted)))).all()
    if len(cases) != len(wanted):
        raise BadRequestError("One or more of these test cases do not exist")
    tickets = {
        ticket.id: ticket
        for ticket in await db.scalars(
            select(JiraTicket).where(JiraTicket.id.in_({case.ticket_id for case in cases}))
        )
    }
    steps: dict[UUID, list[TestStep]] = defaultdict(list)
    for step in await db.scalars(
        select(TestStep).where(TestStep.test_case_id.in_(wanted)).order_by(TestStep.step_number)
    ):
        steps[step.test_case_id].append(step)

    run = EvaluationRun(
        status=EvaluationRunStatus.COMPLETED,
        metric_set=metric_set,
        test_case_count=len(cases),
        requested_by=user_id,
        started_at=datetime.now(UTC),
    )
    db.add(run)
    await db.flush()
    found = [
        (case, evaluate(_item(case, steps[case.id], tickets.get(case.ticket_id), metric_set)))
        for case in cases
    ]
    db.add_all(
        EvaluationResult(
            run_id=run.id,
            test_case_id=case.id,
            test_case_ref=str(case.test_case_id),
            title=case.title,
            metrics={name: metric.model_dump() for name, metric in result.metrics.items()},
            overall_score=Decimal(str(result.overall_score)),
            passed=result.passed,
            eval_duration_ms=result.eval_duration_ms,
            model_used=MODEL,
        )
        for case, result in found
    )
    run.passed_count = sum(result.passed for _, result in found)
    run.failed_count = len(found) - run.passed_count
    average = sum(result.overall_score for _, result in found) / len(found)
    run.average_score = Decimal(str(round(average, 4)))
    run.completed_at = datetime.now(UTC)
    await db.commit()
    return run


async def results_of(db: AsyncSession, run_id: UUID) -> Sequence[EvaluationResult]:
    query = select(EvaluationResult).where(EvaluationResult.run_id == run_id)
    return (await db.scalars(query.order_by(EvaluationResult.created_at))).all()


async def latest_result(db: AsyncSession, test_case_id: UUID) -> EvaluationResult | None:
    result: EvaluationResult | None = await db.scalar(
        select(EvaluationResult)
        .where(EvaluationResult.test_case_id == test_case_id)
        .order_by(EvaluationResult.created_at.desc())
        .limit(1)
    )
    return result
