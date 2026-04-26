from __future__ import annotations

from fastapi import FastAPI

from .evaluator import EvaluationEngine
from .mcp_server import create_mcp_server
from .schemas import (
    BatchEvaluationRequest,
    BatchEvaluationResponse,
    HealthResponse,
    MetricsResponse,
    SingleEvaluationRequest,
    SingleEvaluationResponse,
)

engine = EvaluationEngine()
app = FastAPI(title="ReqForge DeepEval Sidecar", version="0.1.0")


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        engine=engine.engine_name,
        available_metrics=["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"],
        details={"model": engine.model_name},
    )


@app.get("/metrics", response_model=MetricsResponse)
async def metrics() -> MetricsResponse:
    return MetricsResponse(metrics=["correctness", "faithfulness", "completeness", "relevancy", "structural_quality"])


@app.post("/evaluate", response_model=SingleEvaluationResponse)
async def evaluate(request: SingleEvaluationRequest) -> SingleEvaluationResponse:
    return await engine.evaluate_single(request)


@app.post("/evaluate/batch", response_model=BatchEvaluationResponse)
async def evaluate_batch(request: BatchEvaluationRequest) -> BatchEvaluationResponse:
    return await engine.evaluate_batch(request)


mcp_server = create_mcp_server(engine)
if mcp_server is not None:
    if hasattr(mcp_server, "http_app"):
        app.mount("/mcp", mcp_server.http_app())
    elif hasattr(mcp_server, "asgi_app"):
        app.mount("/mcp", mcp_server.asgi_app())
