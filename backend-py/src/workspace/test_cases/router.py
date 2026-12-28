from __future__ import annotations

import math
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.exceptions import BadRequestError, NotFoundError
from src.identity.security import CurrentUser, get_current_user, require_roles
from src.workspace.test_cases.models import (
    TestCase,
    TestCasePriority,
    TestCaseStatus,
    TestCaseType,
    TestStep,
)

router = APIRouter(prefix="/test-cases", tags=["test-cases"])


class GenericPayload(BaseModel):
    model_config = ConfigDict(extra="allow")


class RejectRequest(BaseModel):
    reason: str | None = None


class BulkActionRequest(BaseModel):
    ids: list[UUID] = Field(min_length=1)
    action: str = Field(min_length=1)
    reason: str | None = None


def _ser_step(s: TestStep) -> dict[str, Any]:
    return {
        "id": str(s.id),
        "testCaseId": str(s.test_case_id),
        "stepNumber": s.step_number,
        "action": s.action,
        "inputData": s.input_data,
        "expectedResult": s.expected_result,
        "precondition": s.precondition,
    }


def _ser_tc(tc: TestCase, steps: list[TestStep] | None = None) -> dict[str, Any]:
    out = {
        "id": str(tc.id),
        "testCaseId": tc.test_case_id,
        "ticketId": str(tc.ticket_id),
        "title": tc.title,
        "module": tc.module,
        "type": tc.type.value if hasattr(tc.type, "value") else str(tc.type),
        "priority": tc.priority.value if hasattr(tc.priority, "value") else str(tc.priority),
        "status": tc.status.value if hasattr(tc.status, "value") else str(tc.status),
        "tags": tc.tags or [],
        "traceabilityLink": tc.traceability_link,
        "generatedByModel": tc.generated_by_model,
        "generatedByProvider": tc.generated_by_provider,
        "tokensInput": tc.tokens_input,
        "tokensOutput": tc.tokens_output,
        "generationCost": float(tc.generation_cost),
        "rejectionReason": tc.rejection_reason,
        "approvedAt": tc.approved_at.isoformat() if tc.approved_at else None,
        "approvedBy": str(tc.approved_by) if tc.approved_by else None,
        "createdAt": tc.created_at.isoformat() if tc.created_at else None,
        "updatedAt": tc.updated_at.isoformat() if tc.updated_at else None,
    }
    if steps is not None:
        out["steps"] = [_ser_step(s) for s in steps]
    return out


@router.get("")
async def list_test_cases(
    page: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
    status_filter: TestCaseStatus | None = Query(default=None, alias="status"),
    type_filter: TestCaseType | None = Query(default=None, alias="type"),
    priority: TestCasePriority | None = Query(default=None),
    ticketId: UUID | None = Query(default=None),
    module: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    filters = []
    if status_filter:
        filters.append(TestCase.status == status_filter)
    if type_filter:
        filters.append(TestCase.type == type_filter)
    if priority:
        filters.append(TestCase.priority == priority)
    if ticketId:
        filters.append(TestCase.ticket_id == ticketId)
    if module:
        filters.append(TestCase.module == module)
    if search:
        filters.append(TestCase.title.ilike(f"%{search}%"))

    count_stmt = select(func.count(TestCase.id))
    if filters:
        count_stmt = count_stmt.where(*filters)
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    stmt = select(TestCase)
    if filters:
        stmt = stmt.where(*filters)
    rows = (
        (
            await db.execute(
                stmt.order_by(TestCase.created_at.desc())
                .offset((page - 1) * pageSize)
                .limit(pageSize)
            )
        )
        .scalars()
        .all()
    )
    total_pages = math.ceil(total / pageSize) if total > 0 else 0
    return {
        "data": [_ser_tc(r) for r in rows],
        "pagination": {
            "page": page,
            "pageSize": pageSize,
            "limit": pageSize,
            "total": total,
            "totalPages": total_pages,
        },
        "total": total,
        "page": page,
        "pageSize": pageSize,
        "totalPages": total_pages,
    }


@router.get("/{tc_id}")
async def get_test_case(
    tc_id: UUID,
    _user: CurrentUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc = await db.get(TestCase, tc_id)
    if tc is None:
        raise NotFoundError("Test case not found")
    steps = (
        (
            await db.execute(
                select(TestStep)
                .where(TestStep.test_case_id == tc.id)
                .order_by(TestStep.step_number)
            )
        )
        .scalars()
        .all()
    )
    return _ser_tc(tc, steps=steps)


@router.patch("/{tc_id}")
async def update_test_case(
    tc_id: UUID,
    dto: GenericPayload,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc = await db.get(TestCase, tc_id)
    if tc is None:
        raise NotFoundError("Test case not found")
    d = dto.model_dump(exclude_unset=True)
    if "title" in d:
        tc.title = d["title"]
    if "module" in d:
        tc.module = d["module"]
    if "type" in d:
        tc.type = TestCaseType(d["type"])
    if "priority" in d:
        tc.priority = TestCasePriority(d["priority"])
    if "tags" in d:
        tc.tags = d["tags"]
    await db.commit()
    await db.refresh(tc)
    return _ser_tc(tc)


@router.post("/{tc_id}/approve")
async def approve_test_case(
    tc_id: UUID,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc = await db.get(TestCase, tc_id)
    if tc is None:
        raise NotFoundError("Test case not found")
    tc.status = TestCaseStatus.APPROVED
    tc.approved_at = datetime.now(UTC)
    tc.approved_by = user.user_id
    tc.rejection_reason = None
    await db.commit()
    await db.refresh(tc)
    return _ser_tc(tc)


@router.post("/{tc_id}/reject")
async def reject_test_case(
    tc_id: UUID,
    dto: RejectRequest,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc = await db.get(TestCase, tc_id)
    if tc is None:
        raise NotFoundError("Test case not found")
    tc.status = TestCaseStatus.REJECTED
    tc.rejection_reason = dto.reason
    await db.commit()
    await db.refresh(tc)
    return _ser_tc(tc)


@router.post("/{tc_id}/regenerate")
async def regenerate_test_case(
    tc_id: UUID,
    _user: CurrentUser = Depends(require_roles("admin", "qa_lead", "qa_tester")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    tc = await db.get(TestCase, tc_id)
    if tc is None:
        raise NotFoundError("Test case not found")
    return {"message": "Regeneration queued", "testCaseId": str(tc.id)}


@router.post("/bulk-action")
async def bulk_action(
    dto: BulkActionRequest,
    user: CurrentUser = Depends(require_roles("admin", "qa_lead")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    action = dto.action.lower().strip()
    if action not in {"approve", "reject", "archive"}:
        raise BadRequestError(f"Unsupported bulk action '{dto.action}'")
    rows = (await db.execute(select(TestCase).where(TestCase.id.in_(dto.ids)))).scalars().all()
    for tc in rows:
        if action == "approve":
            tc.status = TestCaseStatus.APPROVED
            tc.approved_at = datetime.now(UTC)
            tc.approved_by = user.user_id
        elif action == "reject":
            tc.status = TestCaseStatus.REJECTED
            tc.rejection_reason = dto.reason
        else:
            tc.status = TestCaseStatus.ARCHIVED
    await db.commit()
    return {"updated": len(rows), "action": action}
