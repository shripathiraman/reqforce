from __future__ import annotations

from uuid import UUID

from src.dependencies import Db, User
from src.exceptions import NotFoundError
from src.workspace.export.models import ExportJob


async def own_export(job_id: UUID, user: User, db: Db) -> ExportJob:
    job = await db.get(ExportJob, job_id)
    if job is None or job.user_id != user.user_id:
        raise NotFoundError("Export job not found")
    return job
