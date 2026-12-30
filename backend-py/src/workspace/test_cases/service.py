from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import ColumnElement, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.models import AuditActionType, AuditEntityType
from src.audit.tracking import record
from src.exceptions import BadRequestError
from src.pipeline.jira.models import JiraProject, JiraTicket
from src.schemas import paginate
from src.workspace.test_cases.models import TestCase, TestCaseStatus, TestStep
from src.workspace.test_cases.schemas import (
    BulkActionRequest,
    StepInput,
    TestCaseDetailResponse,
    TestCaseFilters,
    TestCaseListResponse,
    TestCaseResponse,
    UpdateTestCaseRequest,
)


async def list_test_cases(db: AsyncSession, filters: TestCaseFilters) -> TestCaseListResponse:
    conditions = _conditions(filters)
    total = await db.scalar(select(func.count(TestCase.id)).where(*conditions)) or 0
    rows = await db.scalars(
        select(TestCase)
        .where(*conditions)
        .order_by(TestCase.created_at.desc(), TestCase.test_case_id.desc())
        .offset((filters.page - 1) * filters.page_size)
        .limit(filters.page_size)
    )
    return TestCaseListResponse(
        data=[TestCaseResponse.model_validate(row) for row in rows],
        pagination=paginate(filters.page, filters.page_size, total),
    )


def _conditions(filters: TestCaseFilters) -> list[ColumnElement[bool]]:
    equals = {
        TestCase.status: filters.status,
        TestCase.type: filters.type,
        TestCase.priority: filters.priority,
        TestCase.ticket_id: filters.ticket_id,
        TestCase.module: filters.module,
        TestCase.traceability_link: filters.story_key,
    }
    conditions: list[ColumnElement[bool]] = [
        column == value for column, value in equals.items() if value
    ]
    if filters.search:
        conditions.append(TestCase.title.icontains(filters.search, autoescape=True))
    if filters.project_key:
        conditions.append(
            TestCase.ticket_id.in_(
                select(JiraTicket.id)
                .join(JiraProject, JiraProject.id == JiraTicket.project_id)
                .where(JiraProject.project_key == filters.project_key)
            )
        )
    return conditions


async def with_steps(db: AsyncSession, test_case: TestCase) -> TestCaseDetailResponse:
    steps = await db.scalars(
        select(TestStep).where(TestStep.test_case_id == test_case.id).order_by(TestStep.step_number)
    )
    summary = TestCaseResponse.model_validate(test_case).model_dump()
    return TestCaseDetailResponse.model_validate({**summary, "steps": steps.all()})


async def update_test_case(
    db: AsyncSession, test_case: TestCase, changes: UpdateTestCaseRequest
) -> TestCaseDetailResponse:
    for field in changes.model_fields_set - {"steps"}:
        setattr(test_case, field, getattr(changes, field))
    if "steps" in changes.model_fields_set:
        before = await _step_snapshot(db, test_case.id)
        await _replace_steps(db, test_case.id, changes.steps)
        after = await _step_snapshot(db, test_case.id)
        if after != before:
            record(
                db,
                AuditActionType.EDIT,
                AuditEntityType.TEST_CASE,
                str(test_case.id),
                before={"steps": before},
                after={"steps": after},
            )
    await db.commit()
    await db.refresh(test_case)
    return await with_steps(db, test_case)


async def _replace_steps(db: AsyncSession, test_case_id: UUID, steps: list[StepInput]) -> None:
    await db.execute(delete(TestStep).where(TestStep.test_case_id == test_case_id))
    db.add_all(TestStep(test_case_id=test_case_id, **step.model_dump()) for step in steps)
    await db.flush()


async def _step_snapshot(db: AsyncSession, test_case_id: UUID) -> list[dict[str, Any]]:
    steps = await db.scalars(
        select(TestStep).where(TestStep.test_case_id == test_case_id).order_by(TestStep.step_number)
    )
    return [StepInput.model_validate(step).model_dump(by_alias=True) for step in steps]


def _require_pending(test_case: TestCase, action: str) -> None:
    if test_case.status != TestCaseStatus.PENDING_REVIEW:
        raise BadRequestError(f"Cannot {action} test case with status: {test_case.status.value}")


def _approve(test_case: TestCase, user_id: UUID) -> None:
    test_case.status = TestCaseStatus.APPROVED
    test_case.approved_at = datetime.now(UTC)
    test_case.approved_by = user_id


def _reject(test_case: TestCase, reason: str | None) -> None:
    test_case.status = TestCaseStatus.REJECTED
    test_case.rejection_reason = reason


async def approve(db: AsyncSession, test_case: TestCase, user_id: UUID) -> TestCase:
    _require_pending(test_case, "approve")
    _approve(test_case, user_id)
    await db.commit()
    await db.refresh(test_case)
    return test_case


async def reject(db: AsyncSession, test_case: TestCase, reason: str) -> TestCase:
    _require_pending(test_case, "reject")
    _reject(test_case, reason)
    await db.commit()
    await db.refresh(test_case)
    return test_case


async def bulk_action(db: AsyncSession, dto: BulkActionRequest, user_id: UUID) -> int:
    """Approve and reject skip a test case that is not pending. Returns how many changed."""
    if dto.action == "reject" and not dto.reason:
        raise BadRequestError("Reason is required for bulk reject")
    rows = await db.scalars(select(TestCase).where(TestCase.id.in_(dto.test_case_ids)))
    changed = 0
    for test_case in rows:
        if dto.action == "archive":
            test_case.status = TestCaseStatus.ARCHIVED
        elif test_case.status != TestCaseStatus.PENDING_REVIEW:
            continue
        elif dto.action == "approve":
            _approve(test_case, user_id)
        else:
            _reject(test_case, dto.reason)
        changed += 1
    await db.commit()
    return changed
