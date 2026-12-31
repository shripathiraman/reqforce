from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID

import bcrypt
import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.audit.tracking import Actor, track
from src.config import settings
from src.database import get_db, set_tenant_context
from src.exceptions import ForbiddenError, UnauthorizedError
from src.identity.sessions.models import UserSession
from src.identity.sessions.service import find_open_session

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    sub: str
    email: str
    name: str
    role: str
    tenant_id: str
    session: UserSession

    @property
    def user_id(self) -> UUID:
        return UUID(self.sub)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_jwt_token(payload: dict[str, Any], expires_in_seconds: int) -> str:
    now = datetime.now(UTC)
    claims = {
        **payload,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=expires_in_seconds)).timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret, algorithm="HS256")


def decode_jwt_token(token: str) -> dict[str, Any]:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired token") from exc


async def get_current_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Missing or invalid authorization header")

    # A token from before 2026-12-31 has no session, and a change-password token never has one
    session_id = decode_jwt_token(credentials.credentials).get("sid")
    if not session_id:
        raise UnauthorizedError("Invalid access token")
    found = await find_open_session(db, UUID(session_id))
    if found is None:
        raise UnauthorizedError("Your session has ended")
    # From the database and not from the token, so that a new role counts at once
    session, account = found

    tenant_id = str(account.tenant_id or settings.default_tenant_id)
    # Enforce PostgreSQL RLS for this authenticated user's tenant
    await set_tenant_context(db, tenant_id)

    user = CurrentUser(
        sub=str(account.id),
        email=account.email,
        name=account.name,
        role=account.role.value,
        tenant_id=tenant_id,
        session=session,
    )
    ip_address = request.client.host if request.client else None
    actor = Actor(
        user.user_id, user.name, user.role, ip_address, request.headers.get("user-agent")
    )
    track(db, actor)
    return user


def require_roles(*allowed_roles: str):
    """Dependency factory mirroring NestJS @Roles(...) + RolesGuard."""

    async def _check_role(user: Annotated[CurrentUser, Depends(get_current_user)]) -> CurrentUser:
        if user.role not in allowed_roles:
            raise ForbiddenError("Insufficient permissions")
        return user

    return _check_role
