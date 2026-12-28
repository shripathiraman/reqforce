"""Run an experiment against a Langfuse dataset using ReqForge's EvaluationEngine.

Mirrors PromptAnalyzer's runExperiment.ts.
Usage (inside backend-py container):
    python -m src.eval_runner.run_experiment --run baseline-v1
"""

from __future__ import annotations

import argparse
import asyncio
from datetime import UTC, datetime

from src.eval_runner.dataset_items import DEFAULT_DATASET_NAME
from src.langfuse_client import (
    ensure_score_configs,
    flush_langfuse,
    get_langfuse_client,
    is_langfuse_configured,
    record_trace_score,
)
from src.pipeline.evaluation.engine import EvaluationEngine
from src.pipeline.evaluation.eval_schemas import SingleEvaluationRequest


async def run_experiment(
    *,
    run_name: str,
    dataset_name: str = DEFAULT_DATASET_NAME,
) -> dict:
    if not is_langfuse_configured():
        raise RuntimeError("Langfuse keys are not configured.")

    await ensure_score_configs()
    lf = get_langfuse_client()
    if lf is None:
        raise RuntimeError("Failed to initialize Langfuse client.")

    engine = EvaluationEngine()
    dataset = lf.get_dataset(dataset_name)

    results = []
    matches = 0
    for item in dataset.items:
        req = SingleEvaluationRequest.model_validate(item.input)
        eval_res = await engine.evaluate_single(req)
        expected_pass = bool((item.expected_output or {}).get("shouldPass", True))
        matched = eval_res.passed == expected_pass
        if matched:
            matches += 1

        trace = lf.trace(
            name="ReqForge Test Case Evaluation",
            input=item.input,
            output=eval_res.model_dump(),
            metadata={
                "runName": run_name,
                "dataset": dataset_name,
                "engine": eval_res.engine,
                "model": eval_res.model_used,
                "environment": "experiment",
            },
        )
        item.link(trace, run_name, run_description=f"EvaluationEngine ({engine.engine_name})")

        record_trace_score(trace.id, "eval_overall_score", eval_res.overall_score)
        record_trace_score(trace.id, "eval_passed", 1 if eval_res.passed else 0)
        record_trace_score(
            trace.id,
            "eval_expected_match",
            1 if matched else 0,
            comment=f"expected_pass={expected_pass}, actual_pass={eval_res.passed}",
        )
        results.append(
            {
                "itemId": item.id,
                "score": eval_res.overall_score,
                "passed": eval_res.passed,
                "expectedPass": expected_pass,
                "matched": matched,
            }
        )

    flush_langfuse()
    total = len(results)
    accuracy = round((matches / total) * 100, 1) if total else 0.0
    summary = {
        "runName": run_name,
        "dataset": dataset_name,
        "engine": engine.engine_name,
        "totalItems": total,
        "matched": matches,
        "accuracyPct": accuracy,
        "results": results,
    }
    print(
        f"[eval] Run '{run_name}' on '{dataset_name}': "
        f"{matches}/{total} matched expected verdict ({accuracy}%)."
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run ReqForge Langfuse dataset experiment")
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    parser.add_argument("--run", default=f"heuristic-{stamp}", help="Langfuse dataset run name")
    parser.add_argument("--dataset", default=DEFAULT_DATASET_NAME, help="Langfuse dataset name")
    args = parser.parse_args()
    asyncio.run(run_experiment(run_name=args.run, dataset_name=args.dataset))


if __name__ == "__main__":
    main()
