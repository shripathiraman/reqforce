from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from src.dependencies import Db, Lead, Tester, User
from src.pipeline.generator import jobs
from src.pipeline.jira.dependencies import TicketFilter
from src.platform.llm.dependencies import Llm
from src.workspace.test_cases import service
from src.workspace.test_cases.dependencies import existing_test_case
from src.workspace.test_cases.models import TestCase
from src.workspace.test_cases.schemas import (
    BulkActionRequest,
    BulkActionResponse,
    RegenerateResponse,
    RejectRequest,
    TestCaseDetailResponse,
    TestCaseFilters,
    TestCaseListResponse,
    TestCaseResponse,
    UpdateTestCaseRequest,
)

router = APIRouter(prefix="/test-cases", tags=["test-cases"])


@router.get("")
async def list_test_cases(
    filters: Annotated[TestCaseFilters, Query()], _user: User, db: Db
) -> TestCaseListResponse:
    return await service.list_test_cases(db, filters)


@router.get("/{tc_id}")
async def get_test_case(
    test_case: Annotated[TestCase, Depends(existing_test_case)], db: Db
) -> TestCaseDetailResponse:
    return await service.with_steps(db, test_case)


@router.patch("/{tc_id}")
async def update_test_case(
    dto: UpdateTestCaseRequest,
    _user: Tester,
    test_case: Annotated[TestCase, Depends(existing_test_case)],
    db: Db,
) -> TestCaseDetailResponse:
    return await service.update_test_case(db, test_case, dto)


@router.post("/{tc_id}/approve", response_model=TestCaseResponse)
async def approve_test_case(
    user: Lead, test_case: Annotated[TestCase, Depends(existing_test_case)], db: Db
) -> TestCase:
    return await service.approve(db, test_case, user.user_id)


@router.post("/{tc_id}/reject", response_model=TestCaseResponse)
async def reject_test_case(
    dto: RejectRequest,
    _user: Lead,
    test_case: Annotated[TestCase, Depends(existing_test_case)],
    db: Db,
) -> TestCase:
    return await service.reject(db, test_case, dto.reason)


@router.post("/{tc_id}/regenerate")
async def regenerate_test_case(
    user: Tester,
    test_case: Annotated[TestCase, Depends(existing_test_case)],
    visible: TicketFilter,
    db: Db,
    llm: Llm,
) -> RegenerateResponse:
    """The worker writes a replacement, and archives this one when it is saved."""
    await llm.require_key(user.user_id)
    await jobs.regenerate(db, test_case, visible, user)
    return RegenerateResponse(message="Regeneration queued", test_case_id=test_case.id)


@router.post("/bulk-action")
async def bulk_action(dto: BulkActionRequest, user: Lead, db: Db) -> BulkActionResponse:
    updated = await service.bulk_action(db, dto, user.user_id)
    return BulkActionResponse(updated=updated, action=dto.action)
