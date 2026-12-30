"""Rows of `app_configs`. The NestJS backend saved some settings under other keys."""

from __future__ import annotations

import re
from typing import Any

import structlog
from cryptography.exceptions import InvalidTag
from sqlalchemy.ext.asyncio import AsyncSession

from src.identity.crypto import decrypt_token
from src.platform.settings.models import AppConfig

logger = structlog.get_logger(__name__)

# "****1234", or "abcd...1234" from an earlier version of this API
MASK = re.compile(r"^\*+|^.{4}\.\.\..{4}$")


async def load_value(db: AsyncSession, key: str) -> dict[str, Any] | None:
    row = await db.get(AppConfig, key)
    return dict(row.value) if row and isinstance(row.value, dict) else None


async def save_value(
    db: AsyncSession, key: str, value: dict[str, Any], updated_by: str, description: str
) -> AppConfig:
    """Adds the change to the session. The caller commits."""
    row = await db.get(AppConfig, key)
    if row is None:
        row = AppConfig(key=key, description=description)
        db.add(row)
    row.value = value
    row.updated_by = updated_by
    return row


def is_mask(secret: str) -> bool:
    return bool(MASK.match(secret))


def mask(secret: str) -> str:
    if not secret:
        return ""
    return "****" if len(secret) <= 8 else "*" * (len(secret) - 4) + secret[-4:]


def reveal(stored: str | None) -> str:
    """The secret itself. Empty if there is none, or if another encryption key was used.

    NestJS saved LLM keys in plain text.
    """
    if not stored or is_mask(stored):
        return ""
    if stored.count(":") != 2:
        return stored
    try:
        return decrypt_token(stored)
    except (InvalidTag, ValueError):
        logger.warning("stored_secret_unreadable")
        return ""
