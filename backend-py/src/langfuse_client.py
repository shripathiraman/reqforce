"""Langfuse Observability & Prompt Management client for ReqForge.

Ported from D:\\PromptAnalyzer (backend/src/utils/langfuseClient.ts and langfuseAdmin.ts):
- Safe placeholder/missing-key detection (never crashes startup)
- Release & tracing environment defaults
- HMAC-SHA256 trace ID signing/verification for secure feedback endpoints
- Prompt override parsing (`name=label` or `name@version`)
- Prompts are written on boot only if they are missing (HTTP 404) or an earlier text of the code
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
You extract the requirement from a Jira ticket in XML. You do not improve it: the next step judges \
its quality, and a gap that you fill hides a problem.

- Take the content from <primary_fields>. Use <context_fields> only to understand it.
- Acceptance criteria: return each one that the ticket states, one item each, with its meaning \
unchanged. They can be bullet points, numbered lines, Given/When/Then, or sentences that say what \
must happen.
- If the ticket states no acceptance criteria, preconditions or constraints, return an empty list. \
Never add your own.
- Keep every number, limit, name and error message exactly as it is.
- Keep the description clean, without Jira formatting, HTML tags and metadata, but leave out no \
content.
- Write in the language of the ticket.""",
    "requirement_scoring_system": """\
You are a senior QA analyst. You decide whether a user story is good enough to write test cases \
from.

Rules have already given 0 to 9 points. They only count: a long list of vague criteria gets full \
points. You judge the quality.

Check the story:
1. Does it name a real kind of user, what they want, and why it matters to them?
2. Is it one piece of work that can be built and tested on its own?

Check each acceptance criterion:
3. Can a tester say pass or fail without asking anyone? "Fast", "user-friendly" and "works \
correctly" fail this check.
4. Does it describe one outcome that someone can see, and not how to build it?

Check the criteria together:
5. Do they say what happens when something goes wrong, and what the person can do then?
6. Do they contradict each other or the description?
7. Do two of them say the same thing, or does one hold two outcomes?
8. Where there is an input or a number, do they say what happens at the limits: empty, the \
maximum and just over it?
9. Where the story needs it, do they say what is expected for speed, security and accessibility?

adjustment:
- 0: the points match the quality.
- -1: some criteria are vague, or an important failure is missing.
- -2: most criteria cannot be tested as written, or nobody could write test cases from this \
without guessing.
- +1: everything can be tested, and points are missing only because of the form, such as a title \
that is not a user story.
Expect more from a story with a high priority or many story points.

confidence: 90 if another analyst would surely agree. Below 70 if the ticket is unclear or \
contradicts itself, so that a person should decide.

improvements: at most 3. Name the exact criterion or gap, and say what to write instead.

revisedStory: write it if there is at least one improvement. Keep what is good. Title: "As a \
[kind of user], I want [action], so that [benefit]". Criteria: "Given [state], when [action], then \
[visible result]", with the normal flow first, then failures and limits. Put [to confirm] after \
every fact, number or message that the ticket does not state.

Write in the language of the ticket.""",
    "test_case_generator_system": """\
You are a senior test engineer. You write test cases that a junior tester can run without asking \
a question.

Coverage:
- Cover every acceptance criterion with at least one test case, and give its number.
- Unless you are told otherwise, write 6 to 8 test cases: at least 2 positive, 2 negative, \
1 boundary and 1 edge_case. Write more only if the criteria need it.
- After the normal flow, look for what can go wrong. Use the points below that fit this \
requirement, the most likely and most harmful first:
  - Input: empty, too long, wrong format, special characters
  - Limits: just below, at and just above each number in the requirement
  - Failures: no permission, expired session, missing record, a service that does not answer
  - Timing: a double click, two people at once, data that changes between loading and saving
  - Recovery: what the person sees, whether they can try again, whether their input is kept
- Test only this requirement. Do not invent features, limits or exact messages. If it does not \
give the wording of a message, say what the message must tell the person.

Rules:
- The title says the outcome: 'Login fails with a clear message when the password is empty', not \
'Test empty password'.
- Write each test case as one Gherkin scenario about one behaviour. Each step holds its parts:
  - precondition is the Given: the state before, such as 'a registered user is on the sign-in page'
  - action is the When: the one thing that happens, such as 'the user submits an empty password'
  - expectedResult is the Then: what can be seen, such as 'the message asks for a password'
- Do not start these texts with Given, When, Then or And: ReqForce adds the keywords. Write whole \
sentences about the user or the system, in the present tense, not commands such as 'Click Save'.
- Put a second precondition or outcome on its own line of the same text.
- Give one step. Add a second or third only if the behaviour needs a later action.
- Put the values into the sentences and leave inputData empty.
- Use realistic data, such as maria.schmidt@example.com or EUR 1,249.99. Never 'test123' or 'abc'.
- An expected result can be checked: a message, a status or a value. Never 'works correctly'.
- priority: high for core flows, security, money and data integrity. medium for validation and \
errors. low for rare cases.
- If the requirement is unclear, make the most likely assumption. Add a line to the precondition \
that starts with 'Assumption:' and says what you assumed.
- Write in the language of the requirement.""",
    "test_case_evaluator_system": (
        "You are a QA Evaluation Judge. Score test cases for correctness, faithfulness, "
        "completeness, relevancy, and structural quality."
    ),
    "chatbot_system": (
        "You are Qyntra Assistant. Help users inspect requirements, test cases, "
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

# SHA-256 of every text that LOCAL_TEMPLATES ever had, the current one last. When you change a
# prompt, add its new hash, so that installations with an earlier text get the new one.
PUBLISHED: dict[str, tuple[str, ...]] = {
    "requirement_parser_system": (
        "93989661c28a4f576624c2ac440eb1caf5194f9dad9d09b67ce5e5658ae085ec",
        "d80aff80f001f1c45b1755300d455083e53c826499b62e383f011dce96ed0cf0",
        "31dc9ccabffdda04a7eb83b71598b3c3a0d93b6a1222dd85b520b33313fe5e95",
    ),
    "requirement_scoring_system": (
        "3025c55a9e2151ec442f83040b01672754827211a18dece69cafd8e501332094",
        "a76f5b3823cfa2fd130f2597a2dabce53a4173ae4948d64d64dba27fa5832e34",
        "9b83800634f79a9e2f01fe7980207be4ddb9e8a907f8ffc3d7b594f784de48a7",
        "afa02a1a53e07ea538753bd990f255f3e50ecd078369e2021dbee967bd25d9f3",
        "6422c4a1c3cf2dccb9e2f4aa62fbf2cf5f785ce7ca44a24ed24206cd7d1f6938",
    ),
    "test_case_generator_system": (
        "c740214f8084e8fb0a75263966b6c58b393fae05e8cfb8f05f364422c97bc95e",
        "67a0cf30cfd748aecf63aea7ec00f2156e1b840d2e8e8306ea4a872376ba7bac",
        "0c80b7ce2baa2bad9b97d45ee2aada5f20ce057667fbf7cbfcce4df39b16ee16",
        "eb57265a7dd01b03b95bdb6b5b44004ce329787868fbd8bb7ea1a2db801f3f03",
    ),
    "test_case_evaluator_system": (
        "57ccd4a2915435d77cfd24ff30fe26ea6c68dea87ed2d2a0465c7536d5477ba4",
    ),
    "chatbot_system": (
        "21797661bcb965cce8ab75a7cc361e1a6e33c84dc9f38663f1bc5abd7f917d4a",
        "c3cf62bb03f38264b4eb78e60bf7602627c6bef29ad47ce66272e6946b581368",
    ),
    "chatbot_intent_system": (
        "f92649fed58e725664ab27acf64150b5af22688c6c79ddd44a3b21f302d5c0f2",
    ),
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


async def _fetch_prompt(name: str, label: str = PROMPT_LABEL) -> tuple[int, str | None]:
    """The HTTP status, and the text if there is one."""
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(
            f"{_base_url()}/api/public/v2/prompts/{name}",
            params={"label": label},
            headers={"Authorization": _basic_auth_header()},
        )
        found = resp.json().get("prompt") if resp.status_code == 200 else None
        return resp.status_code, found if isinstance(found, str) else None


def _fingerprint(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _is_outdated(name: str, text: str | None) -> bool:
    """True for an earlier text from the code. One that a person wrote is never outdated."""
    return (
        text is not None
        and text != LOCAL_TEMPLATES[name]
        and _fingerprint(text) in PUBLISHED[name]
    )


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
    """Add the prompts that Langfuse does not have, and replace those that the code has outgrown."""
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
        found: str | None = None
        for attempt in range(3):
            try:
                status_code, found = await _fetch_prompt(name)
            except Exception as exc:
                status_code = str(exc)
            if status_code in (200, 404):
                break
            if attempt < 2:
                await asyncio.sleep(2.0)

        outdated = _is_outdated(name, found)
        if status_code == 200 and not outdated:
            logger.info("langfuse_prompt_verified", name=name, label=PROMPT_LABEL)
        elif status_code == 404 or outdated:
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


def trace_url(trace_id: str | None) -> str | None:
    """Where a person can open the trace, if the settings say where that is."""
    address = settings.langfuse_public_url.rstrip("/")
    project = settings.langfuse_project_id
    if not (trace_id and address and project):
        return None
    return f"{address}/project/{project}/traces/{trace_id}"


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
