"""Who may manage whom."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from fastapi import Depends

from src.dependencies import Db, Lead
from src.exceptions import BadRequestError, ForbiddenError, NotFoundError
from src.identity.security import CurrentUser
from src.identity.users.models import User, UserRole, UserStatus

# They see only the projects that they are given, and a lead manages them
MEMBER_ROLES = (UserRole.QA_TESTER, UserRole.VIEWER)


def check_may_give(actor: CurrentUser, role: UserRole) -> None:
    if actor.role != UserRole.ADMIN and role not in MEMBER_ROLES:
        raise ForbiddenError("Only an admin can manage admins and lead BAs")


async def existing_user(user_id: UUID, _lead: Lead, db: Db) -> User:
    user = await db.get(User, user_id)
    if user is None or user.status == UserStatus.DELETED:
        raise NotFoundError("User not found")
    return user


ExistingUser = Annotated[User, Depends(existing_user)]


async def managed_user(user: ExistingUser, actor: Lead) -> User:
    """A person whose account `actor` may change."""
    check_may_give(actor, user.role)
    return user


ManagedUser = Annotated[User, Depends(managed_user)]


async def other_user(user: ManagedUser, actor: Lead) -> User:
    """For changes that would lock out the person who makes them."""
    if user.id == actor.user_id:
        raise BadRequestError("You cannot do this to your own account")
    return user
