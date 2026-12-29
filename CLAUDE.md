# ReqForce

Read [ADR 0001](docs/adr/0001-development-standards.md) before writing code. It sets the development standards and wins over any skill or other document. Do not weaken a rule or a check to make a change pass.

## Always

- **Test first.** Use the `tdd` skill for every behaviour change and bug fix.
- **WCAG 2.2 AA** for all UI. Use `accessibility-engineering` to verify it.
- **UI work:** `frontend-design:frontend-design` for direction, then `ui-ux-pro-max`.
- **Backend work:** `fastapi-standards`.
- **New features:** follow Idea to Go: `idea-refine`, `spec-driven-development`, `planning-and-task-breakdown`, `incremental-implementation`, `code-review-and-quality`, `shipping-and-launch`.
- Say what is a stub. A page or an endpoint that exists is not proof that a feature works.

If a skill is not loaded, read it from `.claude/skills/<name>/SKILL.md`.

## Layout

- `frontend/`: React, TypeScript, Vite (npm)
- `backend-py/`: FastAPI, PostgreSQL, Celery (Python 3.12)
- `backend/`, `eval-service/`: legacy. Do not extend or remove them.
- `docs/architecture.md`: how the parts fit, and what works or is a stub. Read it before you trust an endpoint.
- `docs/legacy-behaviour.md`: rules in `backend/` that `backend-py/` must match
- `docs/specs/`: one spec per feature

## Documentation

- One subject, one file. Update an existing document before you add one, and link instead of repeating.
- When a change makes a document wrong, fix the document in the same pull request.
- Do not commit analyses, summaries, plans you have finished, or tool output.

## Checks

```bash
cd backend-py && pip install -e '.[dev]' && ruff check . && mypy src && pytest
cd frontend && npm ci && npm run lint && npm test && npm run build
python tools/standards/check.py --base origin/feat/fastapi-migration
```
