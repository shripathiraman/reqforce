from __future__ import annotations

from uuid import UUID

from src.dependencies import Db, User
from src.exceptions import NotFoundError
from src.workspace.test_cases.models import TestCase


async def existing_test_case(tc_id: UUID, _user: User, db: Db) -> TestCase:
    test_case = await db.get(TestCase, tc_id)
    if test_case is None:
        raise NotFoundError("Test case not found")
    return test_case
