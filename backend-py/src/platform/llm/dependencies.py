from __future__ import annotations

from typing import Annotated

import httpx
from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.dependencies import Db
from src.platform.llm.service import LlmService
from src.platform.settings.llm import get_llm_http_client


def get_llm_service(
    db: Db, http: Annotated[httpx.AsyncClient, Depends(get_llm_http_client)]
) -> LlmService:
    return LlmService(
        async_sessionmaker(db.bind, class_=AsyncSession, expire_on_commit=False), http
    )


Llm = Annotated[LlmService, Depends(get_llm_service)]
