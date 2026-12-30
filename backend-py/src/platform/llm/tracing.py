from __future__ import annotations

from typing import TYPE_CHECKING
from uuid import uuid4

import structlog

from src.langfuse_client import get_langfuse_client
from src.platform.llm.client import Messages, Reply, Route

if TYPE_CHECKING:
    from src.platform.llm.service import LlmCall

logger = structlog.get_logger(__name__)


def trace_attempt(
    call: LlmCall,
    route: Route,
    messages: Messages,
    reply: Reply,
    cost: float,
    error: str | None,
) -> str | None:
    """Queue one attempt for Langfuse. Returns the trace ID, or None if there is no trace."""
    client = get_langfuse_client()
    if client is None:
        return None
    trace_id = str(uuid4())
    entity = {
        "relatedEntityType": call.entity_type.value if call.entity_type else None,
        "relatedEntityId": str(call.entity_id) if call.entity_id else None,
    }
    # Whatever goes wrong in the Langfuse client must not break the call
    try:
        client.trace(
            id=trace_id,
            name=call.action.value,
            user_id=str(call.user_id),
            input=list(messages),
            output=reply.content,
            metadata=entity,
        )
        client.generation(
            trace_id=trace_id,
            name=call.action.value,
            model=route.model,
            input=list(messages),
            output=reply.content,
            usage_details={"input": reply.input_tokens, "output": reply.output_tokens},
            level="ERROR" if error else "DEFAULT",
            status_message=error,
            metadata={
                "provider": route.provider,
                "latencyMs": reply.latency_ms,
                "costEuro": cost,
            },
        )
    except Exception as failure:
        logger.warning("llm_trace_failed", error=str(failure))
        return None
    return trace_id
