# ReqForce

Before writing code, read [ADR 0001](docs/adr/0001-development-standards.md) sections 1, 2, 7 and 8 and "How this is enforced", plus those for your area: 3 and 5 (UI), 4 (backend), 6 (agents and LLM calls). It wins over any skill or other document. Do not weaken a rule or a check to make a change pass.

## Always

- **Test first.** Use the `tdd` skill for every behaviour change and bug fix.
- **WCAG 2.2 AA** for all UI. Use `accessibility-engineering` to verify it.
- Say what is a stub. A page or an endpoint that exists is not proof that a feature works.
- Never claim a test passed or a skill was used unless it was.

## Skills

ADR 0001 section 1 says which skill applies. Load only the rows that match the task. If a skill is not loaded, read `.claude/skills/<name>/SKILL.md`. Never fetch skills from the web; if one is missing, say so.

## Working efficiently

- One task (one pull request) per thread. End with a short handoff and stop.
- Search first; read only the relevant parts of files.
- While working, run only the affected tests, quietly. Run the full Checks once, before the pull request.
- Reinstall dependencies only when a manifest or lock file changes.
- Edit files in place; don't reprint whole files.
- No progress narration. Keep the summary short, but always list failures, skipped checks and stubs.
- Don't use subagents unless I ask.

## Layout

- `frontend/`: React, TypeScript, Vite (npm)
- `backend-py/`: FastAPI, PostgreSQL, Celery (Python 3.12)
- `backend/`, `eval-service/`: legacy. Fix only when needed; do not extend or remove them.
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

If you changed `backend/`, also run `pnpm build` and `pnpm test` there.
