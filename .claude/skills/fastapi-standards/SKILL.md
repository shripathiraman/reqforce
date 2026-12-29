---
name: fastapi-standards
description: ReqForce rules for FastAPI, Pydantic, SQLAlchemy, Alembic and Celery code. Use before writing or reviewing any change in backend-py/.
---

# FastAPI standards

1. Read section 4 of `docs/adr/0001-development-standards.md`. Those rules win over everything below.
2. For the reasoning and examples, read the source guide at its pinned commit:
   https://github.com/zhanymkanov/fastapi-best-practices/blob/5e00aa6095521f0d00e4eec2ef0afa44cd566af4/AGENTS.md
   It has no licence, so link to it and do not copy it into this repository.
3. Work test-first with the `tdd` skill, at the seams listed in section 2 of the ADR.
4. Before you finish, run in `backend-py/`: `ruff check .`, `mypy src` and `pytest`.

If a file you change is listed under `per-file-ignores` or `mypy.overrides` in `backend-py/pyproject.toml`, fix it and delete its entry.
