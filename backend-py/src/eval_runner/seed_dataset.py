"""Seed the ReqForge evaluation dataset into Langfuse (mirrors PromptAnalyzer's seedDataset.ts).

Usage (inside backend-py container):
    python -m src.eval_runner.seed_dataset
"""

from __future__ import annotations

import asyncio

from src.eval_runner.dataset_items import (
    DATASET_ITEMS,
    DEFAULT_DATASET_NAME,
    DEFAULT_DATASET_VERSION,
)
from src.langfuse_client import (
    ensure_score_configs,
    get_langfuse_client,
    initialize_langfuse,
    is_langfuse_configured,
)


async def seed_dataset(dataset_name: str = DEFAULT_DATASET_NAME) -> dict:
    if not is_langfuse_configured():
        raise RuntimeError("Langfuse keys are not configured.")

    await initialize_langfuse()
    await ensure_score_configs()

    lf = get_langfuse_client()
    if lf is None:
        raise RuntimeError("Failed to initialize Langfuse client.")

    good_count = sum(1 for item in DATASET_ITEMS if item["kind"] == "good")
    flawed_count = len(DATASET_ITEMS) - good_count

    lf.create_dataset(
        name=dataset_name,
        description=(
            f"ReqForge evaluation benchmark ({DEFAULT_DATASET_VERSION}): "
            f"{good_count} good and {flawed_count} flawed test cases."
        ),
        metadata={
            "version": DEFAULT_DATASET_VERSION,
            "good": good_count,
            "flawed": flawed_count,
        },
    )

    for item in DATASET_ITEMS:
        lf.create_dataset_item(
            dataset_name=dataset_name,
            id=item["id"],
            input=item["input"],
            expected_output=item["expectedOutput"],
            metadata={"kind": item["kind"], "version": DEFAULT_DATASET_VERSION},
        )

    lf.flush()
    ds = lf.get_dataset(dataset_name)
    result = {
        "dataset": dataset_name,
        "upserted": len(DATASET_ITEMS),
        "good": good_count,
        "flawed": flawed_count,
        "langfuseCount": len(ds.items),
    }
    print(f"[seed] '{dataset_name}': upserted {result['upserted']} items; Langfuse holds {result['langfuseCount']}.")
    return result


if __name__ == "__main__":
    asyncio.run(seed_dataset())
