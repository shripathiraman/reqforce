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

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    sub: str
    email: str
    name: str
    role: str
    tenant_id: str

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

    payload = decode_jwt_token(credentials.credentials)
    sub = payload.get("sub")
    if not sub or payload.get("purpose") == "change-password":
        raise UnauthorizedError("Invalid access token")

    tenant_id = payload.get("tenantId") or settings.default_tenant_id
    # Enforce PostgreSQL RLS for this authenticated user's tenant
    await set_tenant_context(db, tenant_id)

    user = CurrentUser(
        sub=str(sub),
        email=str(payload.get("email", "")),
        name=str(payload.get("name", "")),
        role=str(payload.get("role", "viewer")),
        tenant_id=str(tenant_id),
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
