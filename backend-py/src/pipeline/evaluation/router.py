from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import NotFoundError
from src.identity.security import CurrentUser, require_roles
from src.pipeline.evaluation.engine import EvaluationEngine
from src.pipeline.evaluation.eval_schemas import (
    BatchEvaluationRequest,
    EvaluationItemRequest,
    SingleEvaluationRequest,
    TestCasePayload,
    TestStepPayload,
    TriggerEvaluationRequest,
)
from src.pipeline.evaluation.models import EvaluationResult, EvaluationRun, EvaluationRunStatus
from src.pipeline.jira.models import JiraTicket
from src.workspace.test_cases.models import TestCase, TestStep

router = APIRouter(prefix="/evaluation", tags=["evaluation"])
engine = EvaluationEngine()


def _serialize_run(run: EvaluationRun, results: list[EvaluationResult]) -> dict[str, Any]:
    return {
        "id": str(run.id),
        "status": run.status.value if hasattr(run.status, "value") else str(run.status),
        "metricSet": run.metric_set,
        "testCaseCount": run.test_case_count,
        "passedCount": run.passed_count,
        "failedCount": run.failed_count,
        "averageScore": float(run.average_score) if run.average_score is not None else None,
        "estimatedCostEuro": float(run.estimated_cost_euro),
        "actualCostEuro": float(run.actual_cost_euro),
        "requestedBy": str(run.requested_by) if run.requested_by else None,
        "errorMessage": run.error_message,
        "startedAt": run.started_at.isoformat() if run.started_at else None,
        "completedAt": run.completed_at.isoformat() if run.completed_at else None,
        "createdAt": run.created_at.isoformat() if run.created_at else None,
        "results": [_serialize_result(r) for r in results],
    }


def _serialize_result(r: EvaluationResult) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "runId": str(r.run_id),
        "testCaseId": str(r.test_case_id),
        "testCaseRef": r.test_case_ref,
        "title": r.title,
        "metrics": r.metrics,
        "overallScore": float(r.overall_score),
        "passed": bool(r.passed),
        "costEuro": float(r.cost_euro),
        "evalDurationMs": r.eval_duration_ms,
        "modelUsed": r.model_used,
        "promptTokens": r.prompt_tokens,
        "completionTokens": r.completion_tokens,
        "createdAt": r.created_at.isoformat() if r.created_at else None,
    }


@router.get("/engine/health")
async def evaluation_engine_health() -> dict[str, Any]:
    return {
        "status": "ok",
        "engine": engine.engine_name,
        "available_metrics": [
            "correctness", "faithfulness", "completeness", "relevancy", "structural_quality"
        ],
        "details": {"model": engine.model_name},
    }


@router.post("/evaluate")
async def evaluate_single(request: SingleEvaluationRequest) -> dict[str, Any]:
    return (await engine.evaluate_single(request)).model_dump()


@router.post("/evaluate/batch")
async def evaluate_batch(request: BatchEvaluationRequest) -> dict[str, Any]:
    return (await engine.evaluate_batch(request)).model_dump(mode="json")


@router.post("/trigger", status_code=status.HTTP_202_ACCEPTED)
async def trigger_evaluation(
    dto: TriggerEvaluationRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc_uuids = [UUID(tc_id) for tc_id in dto.testCaseIds]
    run = EvaluationRun(
        status=EvaluationRunStatus.PROCESSING,
        metric_set=dto.metricSet,
        test_case_count=len(tc_uuids),
        requested_by=user.user_id,
        started_at=datetime.now(UTC),
    )
    db.add(run)
    await db.flush()

    test_cases = (
        (await db.execute(select(TestCase).where(TestCase.id.in_(tc_uuids)))).scalars().all()
    )
    passed_count = 0
    failed_count = 0
    scores: list[float] = []
    total_cost = 0.0

    for tc in test_cases:
        steps = (
            (
                await db.execute(
                    select(TestStep)
                    .where(TestStep.test_case_id == tc.id)
                    .order_by(TestStep.step_number)
                )
            )
            .scalars()
            .all()
        )
        ticket = await db.get(JiraTicket, tc.ticket_id)
        req_text = ticket.summary if ticket else tc.title
        jira_desc = ticket.description if ticket else None
        ac = ticket.acceptance_criteria if (ticket and isinstance(ticket.acceptance_criteria, list)) else []
        payload = EvaluationItemRequest(
            test_case=TestCasePayload(
                test_case_id=tc.test_case_id,
                title=tc.title,
                module=tc.module,
                type=tc.type.value if hasattr(tc.type, "value") else str(tc.type),
                priority=tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
                tags=tc.tags if isinstance(tc.tags, list) else [],
                steps=[
                    TestStepPayload(
                        step_number=s.step_number,
                        action=s.action,
                        input_data=s.input_data,
                        expected_result=s.expected_result,
                    )
                    for s in steps
                ],
            ),
            requirement_text=req_text,
            acceptance_criteria=[str(x) for x in ac],
            jira_description=jira_desc,
            metric_names=dto.metricNames
            or ["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"],
        )
        res = await engine.evaluate_single(SingleEvaluationRequest(**payload.model_dump()))
        if res.passed:
            passed_count += 1
        else:
            failed_count += 1
        scores.append(res.overall_score)
        total_cost += res.cost_euro
        db.add(
            EvaluationResult(
                run_id=run.id,
                test_case_id=tc.id,
                test_case_ref=str(tc.test_case_id),
                title=tc.title,
                metrics={k: v.model_dump() for k, v in res.metrics.items()},
                overall_score=Decimal(str(res.overall_score)),
                passed=res.passed,
                cost_euro=Decimal(str(res.cost_euro)),
                eval_duration_ms=res.eval_duration_ms,
                model_used=res.model_used,
                prompt_tokens=res.prompt_tokens,
                completion_tokens=res.completion_tokens,
            )
        )

    run.passed_count = passed_count
    run.failed_count = failed_count
    run.average_score = Decimal(str(round(sum(scores) / len(scores), 4))) if scores else None
    run.actual_cost_euro = Decimal(str(round(total_cost, 6)))
    run.status = EvaluationRunStatus.COMPLETED
    run.completed_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(run)

    return {
        "runId": str(run.id),
        "status": run.status.value,
        "testCaseCount": run.test_case_count,
        "engine": engine.engine_name,
    }


@router.get("/runs/{run_id}")
async def get_run(
    run_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester", "viewer")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    run = await db.get(EvaluationRun, run_id)
    if run is None:
        raise NotFoundError("Evaluation run not found")
    results = (
        (
            await db.execute(
                select(EvaluationResult).where(EvaluationResult.run_id == run.id)
            )
        )
        .scalars()
        .all()
    )
    return _serialize_run(run, results)


@router.get("/results/{test_case_id}/latest")
async def get_latest_result(
    test_case_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester", "viewer")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    row = (
        await db.execute(
            select(EvaluationResult)
            .where(EvaluationResult.test_case_id == test_case_id)
            .order_by(EvaluationResult.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("No evaluation results found for test case")
    return _serialize_result(row)
