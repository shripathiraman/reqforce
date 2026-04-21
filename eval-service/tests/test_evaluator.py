from app.evaluator import EvaluationEngine
from app.schemas import BatchEvaluationRequest, EvaluationItemRequest, SingleEvaluationRequest, TestCasePayload, TestStepPayload


def _payload() -> EvaluationItemRequest:
    return EvaluationItemRequest(
        test_case=TestCasePayload(
            test_case_id="TC-1",
            title="User login flow",
            steps=[
                TestStepPayload(step=1, action="Navigate to login page"),
                TestStepPayload(step=2, action="Enter email user@test.com"),
                TestStepPayload(step=3, action="Enter password ValidPassword123"),
                TestStepPayload(step=4, action="Click login"),
                TestStepPayload(step=5, action="Verify dashboard is displayed"),
            ],
            expected_result="User is redirected to dashboard",
        ),
        requirement_text="User should be able to log in with email and password",
        acceptance_criteria=[
            "System accepts valid email and password",
            "User is redirected to dashboard",
        ],
    )


def test_single_evaluation_scores_within_bounds():
    engine = EvaluationEngine()
    result = __import__("asyncio").run(engine.evaluate_single(SingleEvaluationRequest.model_validate(_payload().model_dump())))
    assert 0.0 <= result.overall_score <= 1.0
    assert set(result.metrics.keys()) == {"correctness", "faithfulness"}


def test_batch_evaluation_returns_all_items():
    engine = EvaluationEngine()
    request = BatchEvaluationRequest(items=[_payload(), _payload()])
    result = __import__("asyncio").run(engine.evaluate_batch(request))
    assert len(result.results) == 2
    assert result.failed_count == 0
