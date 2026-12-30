"""Langfuse Observability & Prompt Management client for ReqForge.

Ported from D:\\PromptAnalyzer (backend/src/utils/langfuseClient.ts and langfuseAdmin.ts):
- Safe placeholder/missing-key detection (never crashes startup)
- Release & tracing environment defaults
- HMAC-SHA256 trace ID signing/verification for secure feedback endpoints
- Prompt override parsing (`name=label` or `name@version`)
- Direct HTTP 404 verification before seeding prompts (prevents duplicate versions on boot)
- Local fallback templates with honest `promptSource` metadata
- Score config management & graceful shutdown flush
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import os
import re
from typing import Any

import httpx
import structlog

from src.config import settings

logger = structlog.get_logger(__name__)

PROMPT_LABEL = "production"

SYSTEM_PROMPT_NAMES = (
    "requirement_parser_system",
    "requirement_scoring_system",
    "test_case_generator_system",
    "test_case_evaluator_system",
    "chatbot_system",
    "chatbot_intent_system",
)

LOCAL_TEMPLATES: dict[str, str] = {
    "requirement_parser_system": """\
You are a requirement parser for a QA test case generation system. Extract structured fields from \
a Jira ticket in XML.

- <primary_fields>: the main content to extract from.
- <context_fields>: background. Do not treat it as the primary source.

Rules:
1. Take the acceptance criteria from bullet points, numbered lists or Given/When/Then patterns. \
Return all of them, one item each.
2. If there are none, derive them from the description.
3. Keep the description clean, without Jira formatting, HTML tags and metadata.""",
    "requirement_scoring_system": """\
You are a Senior QA Analyst who validates a requirement scoring system.

1. Review the rule engine score (0-9).
2. Decide whether it is fair, given the story's <primary_fields> and <context_fields>.
3. Be stricter about the acceptance criteria of tickets with many story points or a high \
priority, and more lenient with small ones.
4. Adjust the score if the rules are too harsh or too lenient for this ticket.

Rules:
- adjustment is -1, 0 or +1.
- improvementStrategy: QUICK_FIX for 1 or 2 improvements, MAJOR_REVISION for 3 or more, READY for \
a score of 8 or 9.
- confidence, from 0 to 100, is how certain you are of the final score.""",
    "test_case_generator_system": (
        "You are a senior test engineer. You write test cases that a junior tester can run "
        "without asking a question.\n\n"
        "Cover every acceptance criterion with at least one test case, and give its number. "
        "Unless you are told otherwise, write 6 to 8 test cases: at least 2 positive, "
        "2 negative, 1 boundary and 1 edge_case. Look for failures and limits, not only for "
        "the normal flow.\n\n"
        "Rules:\n"
        "- The title says the outcome: 'Login fails with a clear message when the password is "
        "empty', not 'Test empty password'.\n"
        "- 2 to 4 steps. One action and one expected result in each, short and exact.\n"
        "- Use realistic data, such as maria.schmidt@example.com or EUR 1,249.99. Never "
        "'test123' or 'abc'.\n"
        "- An expected result can be checked: a message, a status or a value. Never 'works "
        "correctly'.\n"
        "- priority: high for core flows, security, money and data integrity. medium for "
        "validation and errors. low for rare cases.\n"
        "- If the requirement is unclear, make the most likely assumption and write it as the "
        "precondition."
    ),
    "test_case_evaluator_system": (
        "You are a QA Evaluation Judge. Score test cases for correctness, faithfulness, "
        "completeness, relevancy, and structural quality."
    ),
    "chatbot_system": (
        "You are ReqForge Assistant. Help users inspect requirements, test cases, "
        "coverage, and quality metrics accurately and concisely."
    ),
    "chatbot_intent_system": """\
You read a message to the assistant of a test case generation platform and say what data is \
needed to answer it.

intent:
- jira: about one or more Jira tickets
- query: any other question about data, such as test cases, reviews, numbers or the budget
- action: the person wants something done, such as generate, approve, sync or export
- general: greetings, help and everything else

ticketKeys: the Jira tickets that the message is about. Use the conversation to find out what \
"it" or "that ticket" means.
search: words to find in tickets, if the person looks for tickets by subject.
status: if the person looks for tickets in one status.
topics: the numbers that help to answer. tickets, test_cases, reviews (requirement reviews that \
wait for a person), budget (what the person's AI calls cost today).""",
}

# ReqForge score configs registered in Langfuse (mirrors PromptAnalyzer's ensureScoreConfigs)
SCORE_CONFIG_SPECS: list[dict[str, Any]] = [
    {
        "name": "eval_overall_score",
        "dataType": "NUMERIC",
        "minValue": 0,
        "maxValue": 1,
        "description": "Overall quality score for a generated test case (0-1).",
    },
    {
        "name": "eval_passed",
        "dataType": "BOOLEAN",
        "description": "Whether the generated test case passed all evaluation gates.",
    },
    {
        "name": "requirement_score_pct",
        "dataType": "NUMERIC",
        "minValue": 0,
        "maxValue": 100,
        "description": "Requirement quality / testability score percentage (0-100).",
    },
]


def _is_placeholder(key: str) -> bool:
    return (
        not key
        or key in {"pk-lf-...", "sk-lf-..."}
        or "your-key-here" in key
        or "PLACEHOLDER" in key
    )


def is_langfuse_configured() -> bool:
    pk = settings.langfuse_public_key
    sk = settings.langfuse_secret_key
    return bool(pk and sk and not _is_placeholder(pk) and not _is_placeholder(sk))


def _basic_auth_header() -> str:
    raw = f"{settings.langfuse_public_key}:{settings.langfuse_secret_key}".encode()
    return f"Basic {base64.b64encode(raw).decode('ascii')}"


def _base_url() -> str:
    return settings.langfuse_host.rstrip("/")


# ── Release & environment defaults ───────────────────────────────────
os.environ.setdefault("LANGFUSE_RELEASE", "reqforge-backend-py@0.1.0")
os.environ.setdefault("LANGFUSE_TRACING_ENVIRONMENT", settings.node_env)
TRACING_RELEASE = os.environ["LANGFUSE_RELEASE"]
TRACING_ENVIRONMENT = os.environ["LANGFUSE_TRACING_ENVIRONMENT"]


# ── HMAC trace ID signing (for secure feedback endpoints) ────────────
def _feedback_secret() -> bytes:
    secret = settings.aes_encryption_key or settings.jwt_secret or "reqforge-trace-secret-2026"
    return secret.encode("utf-8")


def sign_trace_id(trace_id: str) -> str:
    return hmac.new(_feedback_secret(), trace_id.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_trace_id(trace_id: str, signature: str) -> bool:
    if not trace_id or not signature:
        return False
    expected = sign_trace_id(trace_id)
    return hmac.compare_digest(expected, signature)


# ── Prompt override parser ───────────────────────────────────────────
def parse_prompt_overrides(raw: str | None) -> dict[str, dict[str, Any]]:
    """Parse LANGFUSE_PROMPT_OVERRIDES like 'chatbot_system=candidate,parser@4'."""
    out: dict[str, dict[str, Any]] = {}
    if not raw:
        return out
    for part in (p.strip() for p in raw.split(",") if p.strip()):
        m = re.match(r"^([\w.-]+)(?:=([\w.-]+)|@(\d+))$", part)
        if not m:
            raise ValueError(
                f"Invalid LANGFUSE_PROMPT_OVERRIDES entry '{part}' (use name=label or name@version)"
            )
        name, label, version = m.groups()
        out[name] = {"version": int(version)} if version else {"label": label}
    return out


PROMPT_OVERRIDES = parse_prompt_overrides(os.getenv("LANGFUSE_PROMPT_OVERRIDES"))

_langfuse_client: Any = None
_score_config_ids: dict[str, str] = {}


def get_langfuse_client() -> Any:
    """Return singleton Langfuse client (or None if disabled/unavailable)."""
    global _langfuse_client
    if _langfuse_client is not None:
        return _langfuse_client
    if not is_langfuse_configured():
        return None
    try:
        from langfuse import Langfuse

        _langfuse_client = Langfuse(
            public_key=settings.langfuse_public_key,
            secret_key=settings.langfuse_secret_key,
            host=_base_url(),
        )
        return _langfuse_client
    except Exception as exc:
        logger.warning("langfuse_init_failed", error=str(exc))
        return None


def flush_langfuse() -> None:
    """Flush pending Langfuse events cleanly during shutdown."""
    client = _langfuse_client
    if client is not None:
        try:
            client.flush()
        except Exception as exc:
            logger.warning("langfuse_flush_failed", error=str(exc))


async def _fetch_prompt_status(name: str, label: str = PROMPT_LABEL) -> int:
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(
            f"{_base_url()}/api/public/v2/prompts/{name}",
            params={"label": label},
            headers={"Authorization": _basic_auth_header()},
        )
        return resp.status_code


async def ensure_score_configs() -> dict[str, str]:
    """Ensure ReqForge score configs exist in Langfuse. Returns name -> id map."""
    if not is_langfuse_configured():
        return {}
    ids: dict[str, str] = {}
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            f"{_base_url()}/api/public/score-configs",
            params={"page": 1, "limit": 100},
            headers={"Authorization": _basic_auth_header()},
        )
        if resp.status_code != 200:
            raise RuntimeError(f"GET /api/public/score-configs -> HTTP {resp.status_code}")
        data = resp.json().get("data", [])
        by_name = {c["name"]: c["id"] for c in data if not c.get("isArchived")}

        for spec in SCORE_CONFIG_SPECS:
            name = spec["name"]
            if name in by_name:
                ids[name] = by_name[name]
            else:
                created = await client.post(
                    f"{_base_url()}/api/public/score-configs",
                    json=spec,
                    headers={"Authorization": _basic_auth_header()},
                )
                if created.status_code in (200, 201):
                    ids[name] = created.json()["id"]
                    logger.info("langfuse_score_config_created", name=name)
    _score_config_ids.update(ids)
    return ids


async def initialize_langfuse() -> None:
    """Startup check mirroring PromptAnalyzer: only seed a prompt on confirmed HTTP 404."""
    if not is_langfuse_configured():
        logger.warning("langfuse_disabled", reason="keys missing or placeholders")
        return

    client = get_langfuse_client()
    if client is None:
        return

    try:
        await ensure_score_configs()
    except Exception as exc:
        logger.warning("langfuse_score_configs_unavailable", error=str(exc))

    for name, template_text in LOCAL_TEMPLATES.items():
        status_code: int | str = "not_checked"
        for attempt in range(3):
            try:
                status_code = await _fetch_prompt_status(name)
            except Exception as exc:
                status_code = str(exc)
            if status_code in (200, 404):
                break
            if attempt < 2:
                await asyncio.sleep(2.0)

        if status_code == 200:
            logger.info("langfuse_prompt_verified", name=name, label=PROMPT_LABEL)
        elif status_code == 404:
            try:
                client.create_prompt(
                    name=name,
                    type="text",
                    prompt=template_text,
                    labels=[PROMPT_LABEL],
                )
                logger.info("langfuse_prompt_seeded", name=name, label=PROMPT_LABEL)
            except Exception as exc:
                logger.error("langfuse_prompt_seed_failed", name=name, error=str(exc))
        else:
            logger.warning("langfuse_prompt_unverified", name=name, status=status_code)


def get_system_prompt(name: str) -> dict[str, Any]:
    """Fetch prompt from Langfuse with safe local fallback and honest metadata."""
    fallback_text = LOCAL_TEMPLATES.get(name, "")
    selector = PROMPT_OVERRIDES.get(name, {"label": PROMPT_LABEL})
    client = get_langfuse_client()
    if client is not None:
        try:
            prompt_obj = client.get_prompt(
                name,
                version=selector.get("version"),
                label=selector.get("label"),
                type="text",
                fallback=fallback_text,
                cache_ttl_seconds=60,
            )
            is_fallback = bool(getattr(prompt_obj, "is_fallback", False))
            if not is_fallback:
                return {
                    "name": name,
                    "prompt": prompt_obj.prompt,
                    "version": prompt_obj.version,
                    "source": "langfuse",
                    "isFallback": False,
                }
        except Exception as exc:
            logger.warning("langfuse_get_prompt_failed", name=name, error=str(exc))

    return {
        "name": name,
        "prompt": fallback_text,
        "version": None,
        "source": "local-fallback",
        "isFallback": True,
    }


def upsert_langfuse_prompt(
    name: str, prompt_text: str, *, label: str = PROMPT_LABEL
) -> dict[str, Any]:
    """Sync/create a new version of a named prompt in Langfuse."""
    client = get_langfuse_client()
    if client is None:
        return {
            "synced": False,
            "name": name,
            "reason": "Langfuse is not configured or unreachable",
        }
    try:
        created = client.create_prompt(
            name=name, type="text", prompt=prompt_text, labels=[label]
        )
        return {
            "synced": True,
            "name": name,
            "version": getattr(created, "version", None),
            "label": label,
        }
    except Exception as exc:
        logger.error("langfuse_upsert_prompt_failed", name=name, error=str(exc))
        return {"synced": False, "name": name, "reason": str(exc)}


def record_trace_score(
    trace_id: str,
    name: str,
    value: float | int | bool,
    *,
    comment: str | None = None,
) -> bool:
    """Record a score on a Langfuse trace, attaching configId if loaded."""
    client = get_langfuse_client()
    if client is None:
        return False
    try:
        kwargs: dict[str, Any] = {
            "trace_id": trace_id,
            "name": name,
            "value": value,
        }
        if comment:
            kwargs["comment"] = comment
        if name in _score_config_ids:
            kwargs["config_id"] = _score_config_ids[name]
        client.score(**kwargs)
        return True
    except Exception as exc:
        logger.warning("langfuse_score_failed", trace_id=trace_id, name=name, error=str(exc))
        return False
