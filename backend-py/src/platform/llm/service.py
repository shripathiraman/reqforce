"""Every LLM call goes through `LlmService`. The rules are in docs/specs/llm-calls.md."""

from __future__ import annotations

import asyncio
import json
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from typing import TypeVar
from uuid import UUID

import httpx
from openai.types.chat import ChatCompletionMessageParam
from pydantic import BaseModel, ValidationError
from pydantic.alias_generators import to_snake
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.identity.users.models import User
from src.platform.llm import budget
from src.platform.llm.catalog import PROVIDERS, cost_of, current_model
from src.platform.llm.client import Limits, Messages, ProviderError, Reply, Route, ask
from src.platform.llm.errors import (
    LlmBudgetExceededError,
    LlmNotConfiguredError,
    LlmUnavailableError,
)
from src.platform.llm.tracing import trace_attempt
from src.platform.settings.llm import SLOTS, load_llm_settings
from src.platform.settings.llm_schemas import (
    LlmSettings,
    ProviderSettings,
    Workflow,
    WorkflowProviderResult,
    WorkflowTestResult,
    WorkflowTuning,
)
from src.platform.settings.store import reveal
from src.platform.token_usage.models import (
    TokenUsage,
    TokenUsageActionType,
    TokenUsageProvider,
    TokenUsageRelatedEntityType,
    TokenUsageStatus,
)

Answer = TypeVar("Answer", bound=BaseModel)
Parsed = TypeVar("Parsed")

SIMPLE_WORKFLOWS = {"requirementParsing", "requirementScoring", "intentClassification"}
WORKFLOW_ACTIONS: dict[Workflow, TokenUsageActionType] = {
    "requirementParsing": TokenUsageActionType.PARSING,
    "requirementScoring": TokenUsageActionType.REQUIREMENT_SCORING,
    "testCaseGeneration": TokenUsageActionType.GENERATION,
    "deepevalEvaluation": TokenUsageActionType.TEST_CASE_EVALUATION,
    "smartHelper": TokenUsageActionType.CHATBOT_QUERY,
    "intentClassification": TokenUsageActionType.CHATBOT_QUERY,
}
TEST_MESSAGES: list[ChatCompletionMessageParam] = [
    {"role": "user", "content": "This is a connection test. Reply with the word OK."}
]
JSON_BLOCK = re.compile(r"```(?:json)?(.*?)```", re.DOTALL)


@dataclass(frozen=True)
class LlmCall:
    """Who calls, and what for."""

    user_id: UUID
    role: str
    workflow: Workflow
    action: TokenUsageActionType
    entity_type: TokenUsageRelatedEntityType | None = None
    entity_id: UUID | None = None
    # In place of the workflow's settings. The model is one of the primary provider.
    model: str | None = None
    max_tokens: int | None = None


@dataclass(frozen=True)
class LlmResult:
    content: str
    provider: str
    model: str
    input_tokens: int
    output_tokens: int
    cost_eur: float
    trace_id: str | None


class _Limiter:
    """At most `maxConcurrency` calls at a time in this process."""

    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._size = 0
        self._slots = asyncio.Semaphore()

    def slots(self, size: int) -> asyncio.Semaphore:
        # A Celery task runs in a loop of its own, and a semaphore belongs to one loop
        loop = asyncio.get_running_loop()
        if (loop, size) != (self._loop, self._size):
            self._loop, self._size, self._slots = loop, size, asyncio.Semaphore(size)
        return self._slots


_limiter = _Limiter()


def _extract_json(content: str) -> str:
    """Some models wrap the JSON in a code block or in a sentence."""
    block = JSON_BLOCK.search(content)
    text = block.group(1) if block else content
    start, end = text.find("{"), text.rfind("}")
    return text[start : end + 1] if 0 <= start < end else text


def _estimate(route: Route, messages: Messages, max_tokens: int) -> float:
    letters = sum(len(str(message.get("content", ""))) for message in messages)
    return cost_of(route.provider, route.model, letters // 4 + 1, max_tokens)


class LlmService:
    def __init__(
        self,
        sessions: async_sessionmaker[AsyncSession],
        http: httpx.AsyncClient,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        """`sessions`, because usage is saved even if the caller's own transaction fails."""
        self.http = http
        self._sessions = sessions
        self._sleep = sleep

    async def complete(self, call: LlmCall, system: str, prompt: str) -> LlmResult:
        _, result = await self._run(call, self._messages(system, prompt), str, json_mode=False)
        return result

    async def complete_structured(
        self, call: LlmCall, system: str, prompt: str, schema: type[Answer]
    ) -> tuple[Answer, LlmResult]:
        rules = (
            f"{system}\n\nReply only with JSON that fits this JSON schema:\n"
            f"{json.dumps(schema.model_json_schema())}"
        )

        def parse(content: str) -> Answer:
            return schema.model_validate_json(_extract_json(content))

        return await self._run(call, self._messages(rules, prompt), parse, json_mode=True)

    async def require_key(self, user_id: UUID) -> None:
        """Raise if no AI call can work, so that a person hears it before a job starts."""
        call = LlmCall(user_id, "", "requirementParsing", TokenUsageActionType.PARSING)
        async with self._sessions() as db:
            routes = await self._routes(db, await load_llm_settings(db), call)
        if not any(route.api_key and route.provider in PROVIDERS for route in routes.values()):
            raise LlmNotConfiguredError

    async def test_workflow(
        self, user_id: UUID, role: str, workflow: Workflow
    ) -> WorkflowTestResult:
        """One short, real call to each provider."""
        call = LlmCall(user_id, role, workflow, WORKFLOW_ACTIONS[workflow])
        async with self._sessions() as db:
            settings = await load_llm_settings(db)
            routes = await self._routes(db, settings, call)

        async def check(slot: str) -> WorkflowProviderResult:
            route = routes[slot]
            success, message = await self._probe(call, route, settings, slot)
            return WorkflowProviderResult(
                success=success, message=message, provider=route.provider, model=route.model
            )

        primary, fallback = await asyncio.gather(*(check(slot) for slot in SLOTS))
        return WorkflowTestResult(primary=primary, fallback=fallback)

    async def _probe(
        self, call: LlmCall, route: Route, settings: LlmSettings, slot: str
    ) -> tuple[bool, str]:
        if route.provider not in PROVIDERS:
            return False, f"AI calls to '{route.provider}' are not supported"
        if not route.api_key:
            return False, f"No API key configured for {slot} provider ({route.provider})"
        tuning = self._tuning(settings, call.workflow)
        limits = replace(self._limits(tuning), max_tokens=min(tuning.max_tokens, 64))
        try:
            async with self._sessions() as db:
                estimate = _estimate(route, TEST_MESSAGES, limits.max_tokens)
                await budget.allowed_routes(db, [route], call.user_id, call.role, estimate)
            await self._attempt(call, route, TEST_MESSAGES, limits, settings, json_mode=False)
        except LlmBudgetExceededError as error:
            return False, error.message
        except ProviderError as error:
            return False, error.reason
        return True, f"{route.label} answered"

    @staticmethod
    def _messages(system: str, prompt: str) -> list[ChatCompletionMessageParam]:
        return [{"role": "system", "content": system}, {"role": "user", "content": prompt}]

    @staticmethod
    def _tuning(settings: LlmSettings, workflow: Workflow) -> WorkflowTuning:
        tuning: WorkflowTuning = getattr(settings, to_snake(workflow))
        return tuning

    @staticmethod
    def _limits(tuning: WorkflowTuning, max_tokens: int | None = None) -> Limits:
        return Limits(
            tuning.temperature, max_tokens or tuning.max_tokens, tuning.timeout_ms / 1000
        )

    async def _routes(
        self, db: AsyncSession, settings: LlmSettings, call: LlmCall
    ) -> dict[str, Route]:
        """By slot. A route has an empty key if nobody configured one."""
        tuning = self._tuning(settings, call.workflow)
        user = await db.get(User, call.user_id)
        personal = {
            "primary": user.primary_llm_api_key if user else None,
            "fallback": user.fallback_llm_api_key if user else None,
        }
        chosen = call.model and current_model(settings.primary.provider, call.model)
        own_model = {
            "primary": chosen or tuning.primary_model,
            "fallback": tuning.fallback_model,
        }
        routes: dict[str, Route] = {}
        for slot in SLOTS:
            provider: ProviderSettings = getattr(settings, slot)
            simple = call.workflow in SIMPLE_WORKFLOWS
            routes[slot] = Route(
                provider=provider.provider,
                model=own_model[slot]
                or (provider.simple_model if simple else provider.large_model),
                api_key=reveal(personal[slot]) or reveal(provider.api_key),
            )
        return routes

    async def _run(
        self,
        call: LlmCall,
        messages: list[ChatCompletionMessageParam],
        parse: Callable[[str], Parsed],
        *,
        json_mode: bool,
    ) -> tuple[Parsed, LlmResult]:
        async with self._sessions() as db:
            settings = await load_llm_settings(db)
            routes = [
                route
                for route in (await self._routes(db, settings, call)).values()
                if route.api_key and route.provider in PROVIDERS
            ]
            if not routes:
                raise LlmNotConfiguredError
            tuning = self._tuning(settings, call.workflow)
            limits = self._limits(tuning, call.max_tokens)
            estimate = _estimate(routes[0], messages, limits.max_tokens)
            routes = await budget.allowed_routes(db, routes, call.user_id, call.role, estimate)

        reasons: list[str] = []
        answered = True
        rate_limited = False
        first = True
        for route in routes:
            asked = messages
            for attempt in range(tuning.retry_count + 1):
                last = attempt == tuning.retry_count
                if not first:
                    # The attempts before this one can have used up the budget
                    estimate = _estimate(route, asked, limits.max_tokens)
                    try:
                        async with self._sessions() as db:
                            await budget.allowed_routes(
                                db, [route], call.user_id, call.role, estimate
                            )
                    except LlmBudgetExceededError as error:
                        # Groq can still be allowed when another provider is not
                        if route is routes[-1]:
                            raise
                        reasons.append(error.message.rstrip("."))
                        answered = False
                        break
                first = False
                try:
                    result = await self._attempt(
                        call, route, asked, limits, settings, json_mode=json_mode
                    )
                    return parse(result.content), result
                except ValidationError as error:
                    problems = "\n".join(
                        f"{'.'.join(map(str, problem['loc']))}: {problem['msg']}"
                        for problem in error.errors()
                    )
                    asked = [
                        *messages,
                        {
                            "role": "user",
                            "content": "Your last answer did not fit the JSON schema:\n"
                            f"{problems}\nAnswer again, only with JSON that fits it.",
                        },
                    ]
                    reason = f"{route.label} did not answer in the expected format"
                except ProviderError as error:
                    reason = error.reason
                    answered = False
                    if not error.retry:
                        reasons.append(reason)
                        break
                    if last:
                        rate_limited = rate_limited or error.rate_limited
                    else:
                        wait = settings.retry_backoff_base_ms / 1000 * 2**attempt
                        await self._sleep(wait * 2 if error.rate_limited else wait)
                if last:
                    reasons.append(reason)
        raise LlmUnavailableError(reasons, answered=answered, rate_limited=rate_limited)

    async def _attempt(
        self,
        call: LlmCall,
        route: Route,
        messages: Messages,
        limits: Limits,
        settings: LlmSettings,
        *,
        json_mode: bool,
    ) -> LlmResult:
        """One request, recorded whether it works or not."""
        traced = self._tuning(settings, call.workflow).logging_enabled
        try:
            async with _limiter.slots(settings.max_concurrency):
                reply = await ask(self.http, route, messages, limits, json_mode=json_mode)
        except ProviderError as error:
            status = TokenUsageStatus.TIMEOUT if error.timed_out else TokenUsageStatus.FAILED
            cost = await self._record(call, route, error.reply, status)
            if traced:
                trace_attempt(call, route, messages, error.reply, cost, error.reason)
            raise
        cost = await self._record(call, route, reply, TokenUsageStatus.SUCCESS)
        trace_id = trace_attempt(call, route, messages, reply, cost, None) if traced else None
        return LlmResult(
            content=reply.content,
            provider=route.provider,
            model=route.model,
            input_tokens=reply.input_tokens,
            output_tokens=reply.output_tokens,
            cost_eur=cost,
            trace_id=trace_id,
        )

    async def _record(
        self, call: LlmCall, route: Route, reply: Reply, status: TokenUsageStatus
    ) -> float:
        cost = cost_of(
            route.provider,
            route.model,
            reply.input_tokens,
            reply.output_tokens,
            reply.cached_tokens,
        )
        async with self._sessions() as db:
            db.add(
                TokenUsage(
                    user_id=call.user_id,
                    provider=TokenUsageProvider(route.provider),
                    model=route.model,
                    action_type=call.action,
                    input_tokens=reply.input_tokens,
                    output_tokens=reply.output_tokens,
                    cached_input_tokens=reply.cached_tokens,
                    cost_euro=cost,
                    latency_ms=reply.latency_ms,
                    status=status,
                    related_entity_type=call.entity_type,
                    related_entity_id=call.entity_id,
                )
            )
            await db.flush()
            if cost:
                await budget.alert_admins(db, cost)
            await db.commit()
        return cost
