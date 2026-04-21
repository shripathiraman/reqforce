from __future__ import annotations

from typing import Any

from .evaluator import EvaluationEngine
from .schemas import BatchEvaluationRequest, SingleEvaluationRequest

try:
    from fastmcp import FastMCP
except Exception:  # pragma: no cover - optional dependency at runtime
    FastMCP = None


def create_mcp_server(engine: EvaluationEngine):
    if FastMCP is None:
        return None

    mcp = FastMCP("reqforge-deepeval")

    @mcp.tool()
    async def list_metrics() -> dict[str, Any]:
        return {
            "metrics": ["correctness", "faithfulness"],
            "engine": engine.engine_name,
            "model": engine.model_name,
        }

    @mcp.tool()
    async def evaluate_test_case(payload: dict[str, Any]) -> dict[str, Any]:
        request = SingleEvaluationRequest.model_validate(payload)
        result = await engine.evaluate_single(request)
        return result.model_dump()

    @mcp.tool()
    async def evaluate_batch(payload: dict[str, Any]) -> dict[str, Any]:
        request = BatchEvaluationRequest.model_validate(payload)
        result = await engine.evaluate_batch(request)
        return result.model_dump(mode="json")

    return mcp
