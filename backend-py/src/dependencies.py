"""Dependencies that every domain uses."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.identity.security import CurrentUser, get_current_user, require_roles

Db = Annotated[AsyncSession, Depends(get_db)]
User = Annotated[CurrentUser, Depends(get_current_user)]
Admin = Annotated[CurrentUser, Depends(require_roles("admin"))]
Lead = Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead"))]
Tester = Annotated[CurrentUser, Depends(require_roles("admin", "qa_lead", "qa_tester"))]
