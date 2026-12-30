"""Ask the model for test cases, and check and save its answer."""

from __future__ import annotations

from collections import Counter
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.pipeline.generator.models import GenerationJob
from src.pipeline.generator.schemas import (
    CoverageSummary,
    GeneratedTestCase,
    GenerationOutput,
    JobOptions,
    JobProgress,
)
from src.pipeline.jira.client import description_text
from src.pipeline.jira.models import JiraTicket
from src.platform.llm.agent import UNTRUSTED_INPUT, Agent, Provenance, load_prompt, provenance
from src.platform.llm.service import LlmCall, LlmResult, LlmService
from src.workspace.test_cases.models import TestCase, TestCaseStatus, TestCaseType, TestStep

GENERATOR = Agent(
    id="test-case-generator",
    version="2",
    workflow="testCaseGeneration",
    prompt_name="test_case_generator_system",
)
NO_CRITERIA = "The ticket states none. Test what the description says, and give no numbers."
REPLACEABLE = (TestCaseStatus.PENDING_REVIEW, TestCaseStatus.REJECTED)


def _criteria(ticket: JiraTicket) -> list[str]:
    parsed = (ticket.parsed_fields or {}).get("acceptanceCriteria")
    return [str(item) for item in parsed or ticket.acceptance_criteria or []]


def _bullets(items: list[str]) -> str:
    return "\n".join(f"- {item}" for item in items) or "- None"


def build_prompt(ticket: JiraTicket, options: JobOptions, existing: list[TestCase]) -> str:
    fields = ticket.parsed_fields or {}
    criteria = "\n".join(f"{n}. {text}" for n, text in enumerate(_criteria(ticket), 1))
    parts = [
        f"Write test cases for this requirement.\n\nStory: {ticket.jira_key}",
        f"Title: {fields.get('title') or ticket.summary}",
        f"Module: {fields.get('module') or ticket.module or 'Unknown'}",
        f"Description: {fields.get('description') or description_text(ticket.description)}",
        f"Acceptance criteria:\n{criteria or NO_CRITERIA}",
        f"Preconditions:\n{_bullets(fields.get('preconditions') or [])}",
        f"Constraints:\n{_bullets(fields.get('constraints') or [])}",
    ]
    if options.test_case_types and set(options.test_case_types) != set(TestCaseType):
        parts.append(f"Only these types: {', '.join(options.test_case_types)}")
    if options.replaces:
        old = next((case.title for case in existing if case.id == options.replaces), "")
        parts.append(
            "Write exactly one test case. It replaces this one, and must test the same thing"
            f" better:\n- {old}"
        )
    elif options.missing_only:
        parts.append(
            "These test cases exist already. Write only test cases for what they do not cover:\n"
            + _bullets([f"{case.type.value}: {case.title}" for case in existing])
        )
    return "\n\n".join(parts)


async def current_test_cases(db: AsyncSession, ticket_id: UUID) -> list[TestCase]:
    return list(
        await db.scalars(
            select(TestCase)
            .where(TestCase.ticket_id == ticket_id, TestCase.status != TestCaseStatus.ARCHIVED)
            .order_by(TestCase.test_case_id)
        )
    )


async def generate(
    llm: LlmService,
    call: LlmCall,
    ticket: JiraTicket,
    options: JobOptions,
    existing: list[TestCase],
    celery_id: str | None,
) -> tuple[list[GeneratedTestCase], LlmResult, Provenance]:
    prompt = await load_prompt(GENERATOR.prompt_name)
    output, result = await llm.complete_structured(
        call,
        f"{prompt.text}\n\n{UNTRUSTED_INPUT}",
        build_prompt(ticket, options, existing),
        GenerationOutput,
    )
    source = provenance(
        GENERATOR,
        prompt,
        result,
        issue_key=ticket.jira_key,
        issue_updated_at=ticket.jira_updated_at,
        job_id=celery_id,
    )
    return output.test_cases[: 1 if options.replaces else None], result, source


def summarise(
    ticket: JiraTicket, cases: list[GeneratedTestCase], result: LlmResult, source: Provenance
) -> JobProgress:
    criteria = _criteria(ticket)
    titles = {
        text: [case.title for case in cases if number in case.acceptance_criteria]
        for number, text in enumerate(criteria, 1)
    }
    count = Counter(case.type for case in cases)
    return JobProgress(
        stage="completed",
        progress=100,
        test_cases_generated=len(cases),
        positive_count=count[TestCaseType.POSITIVE],
        negative_count=count[TestCaseType.NEGATIVE],
        boundary_count=count[TestCaseType.BOUNDARY],
        edge_case_count=count[TestCaseType.EDGE_CASE],
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
        estimated_cost_eur=result.cost_eur,
        coverage_summary=CoverageSummary(
            acceptance_criteria_mapping={text: found for text, found in titles.items() if found},
            uncovered=[text for text, found in titles.items() if not found],
        ),
        provenance=source,
    )


async def save(
    db: AsyncSession,
    ticket: JiraTicket,
    job: GenerationJob,
    options: JobOptions,
    cases: list[GeneratedTestCase],
    result: LlmResult,
) -> list[UUID]:
    """Add the new test cases, and archive those that they replace. Returns the new ids."""
    if not options.missing_only:
        replaced = (
            TestCase.id == options.replaces
            if options.replaces
            else TestCase.status.in_(REPLACEABLE)
        )
        await db.execute(
            update(TestCase)
            .where(TestCase.ticket_id == ticket.id, replaced)
            .values(status=TestCaseStatus.ARCHIVED)
        )
    ids = []
    for case in cases:
        row = TestCase(
            ticket_id=ticket.id,
            title=case.title,
            module=case.module,
            type=case.type,
            priority=case.priority,
            status=TestCaseStatus.PENDING_REVIEW,
            tags=case.tags,
            traceability_link=ticket.jira_key,
            generated_by_model=result.model,
            generated_by_provider=result.provider,
            tokens_input=result.input_tokens // len(cases),
            tokens_output=result.output_tokens // len(cases),
            generation_cost=result.cost_eur / len(cases),
            generation_job_id=job.id,
            created_by=job.user_id,
        )
        db.add(row)
        await db.flush()
        db.add_all(
            TestStep(test_case_id=row.id, step_number=number, **step.model_dump())
            for number, step in enumerate(case.steps, 1)
        )
        ids.append(row.id)
    return ids
