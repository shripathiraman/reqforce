from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter

from src.dependencies import Db, Tester, User
from src.exceptions import NotFoundError
from src.pipeline.evaluation import service
from src.pipeline.evaluation.models import EvaluationRun
from src.pipeline.evaluation.schemas import (
    ResultResponse,
    RunResponse,
    TriggerEvaluationRequest,
    TriggerEvaluationResponse,
)

router = APIRouter(prefix="/evaluation", tags=["evaluation"])


@router.post("/trigger")
async def trigger_evaluation(
    dto: TriggerEvaluationRequest, user: Tester, db: Db
) -> TriggerEvaluationResponse:
    """Evaluate now. It asks no AI model, so the scores are saved when the answer comes."""
    run = await service.evaluate_test_cases(db, dto.test_case_ids, dto.metric_set, user.user_id)
    return TriggerEvaluationResponse(
        run_id=run.id,
        status=run.status,
        metric_set=run.metric_set,
        test_case_count=run.test_case_count,
        average_score=float(run.average_score) if run.average_score is not None else None,
    )


@router.get("/runs/{run_id}")
async def get_run(run_id: UUID, _user: User, db: Db) -> RunResponse:
    run = await db.get(EvaluationRun, run_id)
    if run is None:
        raise NotFoundError("Evaluation run not found")
    results = [ResultResponse.model_validate(row) for row in await service.results_of(db, run_id)]
    return RunResponse.model_validate(run).model_copy(update={"results": results})


@router.get("/results/{test_case_id}/latest")
async def get_latest_result(test_case_id: UUID, _user: User, db: Db) -> ResultResponse:
    result = await service.latest_result(db, test_case_id)
    if result is None:
        raise NotFoundError("No evaluation results found for test case")
    return ResultResponse.model_validate(result)
