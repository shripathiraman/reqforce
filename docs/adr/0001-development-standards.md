# ADR 0001: Development standards and required skills

- **Status:** Accepted
- **Date:** 2026-12-29
- **Amended:** 2026-12-31, small-fix rule
- **Decider:** Shripathi
- **Applies to:** `frontend/`, `backend-py/` and every new agent. `backend/` (NestJS) and `eval-service/` are legacy: fix them only when needed, and do not extend them.

## Context

ReqForce (`reqforge` in package names) is growing from one application into a set of about 13 testing agents. Much of the code is written by AI agents, each starting without the last one's context. Before this record:

- Standards were spread over `md/`, and parts were out of date. `md/CLAUDE.md` describes the NestJS backend, and `md/frontend.md` asked for WCAG 2.1.
- There was no CI, so nothing checked any standard.
- The backend had 9 tests for 109 source files. The frontend tested hooks and utilities, but no page or component.

## Decision

This record is the single source for how ReqForce is built. Where another document or a skill disagrees with it, this record wins. `CLAUDE.md` tells every agent to read it, and CI checks what a machine can check.

### 1. Required skills

Use the skill in the right-hand column **before** starting that kind of work. Skills in `.claude/skills/` are copies pinned to a commit, so every session and every contributor gets the same text.

| Work | Skill | Where it lives |
|---|---|---|
| Visual direction for a new page or a redesign | `frontend-design:frontend-design` | Anthropic plugin, installed per account |
| UI and UX rules, components, charts, review | ui-ux-pro-max | `.claude/skills/ui-ux-pro-max` |
| Any behaviour change or bug fix | tdd | `.claude/skills/tdd` |
| Any change in `backend-py/` | FastAPI standards (section 4) | `.claude/skills/fastapi-standards` |
| Idea to Go: define | idea-refine | `.claude/skills/idea-refine` |
| Idea to Go: specify | spec-driven-development | `.claude/skills/spec-driven-development` |
| Idea to Go: plan | planning-and-task-breakdown | `.claude/skills/planning-and-task-breakdown` |
| Idea to Go: build | incremental-implementation | `.claude/skills/incremental-implementation` |
| Idea to Go: verify the UI | accessibility-engineering | `.claude/skills/accessibility-engineering` |
| Idea to Go: verify and debug | debugging-and-error-recovery | `.claude/skills/debugging-and-error-recovery` |
| Idea to Go: review | code-review-and-quality | `.claude/skills/code-review-and-quality` |
| Idea to Go: review auth, secrets, input, LLM calls | security-and-hardening | `.claude/skills/security-and-hardening` |
| Idea to Go: ship | shipping-and-launch | `.claude/skills/shipping-and-launch` |
| Retiring `backend/` or `eval-service/` | deprecation-and-migration | `.claude/skills/deprecation-and-migration` |
| Recording a decision | documentation-and-adrs | `.claude/skills/documentation-and-adrs` |

Sources:

| Source | Pinned commit | Licence |
|---|---|---|
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | `c5bf3c9af7498dd38ffc0cf74b3c244208d42ea6` | MIT |
| [mattpocock/skills](https://github.com/mattpocock/skills/blob/558baad362af1352fb24c7998d758ba15ed8d581/skills/engineering/tdd/SKILL.md) | `558baad362af1352fb24c7998d758ba15ed8d581` | MIT |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills), published at [skills.addy.ie](https://skills.addy.ie/) | `702dac3bb2282d8c88c003acb15070e21331cd08` | MIT |
| [zhanymkanov/fastapi-best-practices](https://github.com/zhanymkanov/fastapi-best-practices) | `5e00aa6095521f0d00e4eec2ef0afa44cd566af4` | None stated, so it is linked and not copied |

Other Anthropic skills are optional. Use one when the work calls for it: `claude-api` for Claude calls, `run` for driving the app, `security-review` before merging sensitive changes, and the `docx`, `xlsx`, `pptx` and `pdf` skills for those files.

**When skills disagree:**

| Topic | Decision |
|---|---|
| TDD: agent-skills also ships a TDD skill | `tdd` from mattpocock/skills is the only one. The other is not installed. |
| UI: two design skills | `frontend-design` sets the direction. `ui-ux-pro-max` checks the result. Existing tokens in `frontend/src/index.css` win over both, unless the task is a redesign. |
| UI: agent-skills has `frontend-ui-engineering`, which targets WCAG 2.1 | Not installed. Skill text that points to it means `ui-ux-pro-max`. |
| Accessibility: `design:accessibility-review` audits WCAG 2.1 | Use `accessibility-engineering`, which audits 2.2. |
| Target size: skills say 44 px, WCAG 2.2 AA says 24 px | 24 by 24 CSS px is the minimum. Aim for 44 on touch layouts. |

To update a skill, copy the new version, change the commit above, and review the diff like any other code. Skill text steers agents, so treat an update as a dependency upgrade.

### 2. Test-driven development

1. **Red before green.** Write one failing test, see it fail for the expected reason, then write only enough code to pass it.
2. **One vertical slice at a time.** Do not write all the tests first and all the code after.
3. **Test behaviour through a public interface.** A refactor that keeps behaviour must not break a test.
4. **Expected values come from an independent source**, such as a literal or the spec. Never recompute them the way the code does.
5. **Mock only what we do not control:** Jira, LLM providers, Langfuse, the clock. Do not mock our own modules or the database.
6. **A bug fix starts with a test that reproduces the bug.**
7. **Refactor after green**, during review.

The `tdd` skill asks for test seams to be agreed before tests are written. These are agreed. Ask only when a change needs a new one.

| Seam | How it is tested |
|---|---|
| HTTP API | `httpx.AsyncClient` with `ASGITransport`, and `app.dependency_overrides` for auth and external services |
| Celery task | Call the task function, then observe the result through the API or the service that reads it |
| Agent | Its typed input and output contract, with the LLM replaced at the provider boundary |
| Database rules (tenant isolation, constraints, migrations) | A real PostgreSQL. SQLite has no row-level security, so it cannot prove tenant isolation. |
| Page or component | Testing Library by role and accessible name, with MSW for the network |
| Frontend hook | `renderHook` with MSW, as in `frontend/src/__tests__/hooks/` |
| Critical user journey | Playwright in a real browser |

A change to source code without a test needs a commit trailer that gives the reason: `Tests-Not-Needed: comment only`.

### 3. Accessibility: WCAG 2.2

The web application conforms to [WCAG 2.2](https://www.w3.org/TR/WCAG22/) **level AA**.

Shripathi confirmed level AA on 2026-12-29. Changing the level needs a new ADR that supersedes this section.

New and changed UI must meet all A and AA criteria. These six are new in 2.2, so older habits and tools miss them:

| Criterion | What it means here |
|---|---|
| 2.4.11 Focus Not Obscured (AA) | The top bar, bottom navigation, floating chatbot and drawers never fully cover the focused element. |
| 2.5.7 Dragging Movements (AA) | Every drag action, such as a slider or reordering, also works with single clicks. |
| 2.5.8 Target Size (AA) | Pointer targets are at least 24 by 24 CSS px, or spaced to match. |
| 3.2.6 Consistent Help (A) | Help and the chatbot launcher keep the same place on every page. |
| 3.3.7 Redundant Entry (A) | A multi-step flow does not ask for the same information twice. |
| 3.3.8 Accessible Authentication (AA) | Login allows paste and password managers, and has no puzzle or memory test. |

Working rules:

- Use native elements first, then Radix primitives. Use ARIA only where neither fits.
- Everything works by keyboard, in a logical order, with visible focus. Do not remove an outline without a visible replacement.
- Every control has a programmatic label. A placeholder is not a label.
- Tie an error to its field with `aria-describedby`, and announce it. Announce job, queue and notification updates with a live region.
- Never use colour as the only signal. Contrast is at least 4.5:1 for text and 3:1 for large text and controls, in both themes.
- Respect `prefers-reduced-motion`. Content reflows at 320 CSS px.

Automated checks find only part of this. A pull request that changes UI also needs a keyboard pass, and a new page or flow needs a screen reader pass and a contrast check in both themes.

### 4. Backend: FastAPI and Python

- **Structure by domain:** `router.py`, `schemas.py`, `models.py`, `service.py`, and `dependencies.py`, `exceptions.py` or `config.py` when needed. Routers handle HTTP. Business logic and queries live in the service.
- **Dependencies:** use `Annotated[T, Depends(...)]`. Validate that a record exists, and who may see it, in a dependency.
- **Async:** no blocking call inside `async def`. Use an async client, or `run_in_threadpool`.
- **Background work:** Celery for anything that is slow, needs a retry, or matters if lost. `BackgroundTasks` only for short work that may be dropped.
- **Jobs are honest:** a status of `QUEUED` means a worker has been sent the job. Tasks are idempotent, retry with a limit, and record failure.
- **Schemas:** Pydantic v2 on every request and response. JSON stays camelCase, because the frontend depends on it.
- **Settings:** new domains get their own `BaseSettings` class.
- **Errors:** raise specific exceptions. Do not catch `Exception` around a route body.
- **Database:** SQLAlchemy 2 async sessions. Join and aggregate in SQL. Every tenant-owned table is tenant-scoped.
- **Migrations:** Alembic only, static and reversible. An irreversible one needs Shripathi's approval.
- **Table names stay plural.** The source guide prefers singular, but the 25 existing tables are plural.
- **Tools:** Ruff for linting and formatting, mypy for types.

### 5. Frontend: React and TypeScript

- Data flows from page to hook to service to the Axios client. Components do not call the API directly.
- TanStack Query holds server state, with keys from `query-keys.config.ts`. Context providers hold global client state only.
- Forms use React Hook Form with a Zod schema.
- New files are TypeScript, without `any`. Use the components in `src/components/ui` before adding new ones.
- Colours, spacing and radii come from tokens, not raw values.
- **npm is the package manager.** `package-lock.json` is the only lockfile that installs, and the Dockerfile uses npm. `pnpm-lock.yaml` is stale.

### 6. Agents and LLM calls

- Every agent declares: ID and version, typed input and output, tools and permissions, model, timeout, retries, approval policy, evaluation metrics, and trace ID.
- Keep deterministic checks separate from LLM judgement, and store them separately.
- Each result records its source Jira issue and version, rule, prompt and model versions, job ID, review decision and timestamps.
- LLM calls go through one shared service that applies budgets, fallback and Langfuse tracing.
- Treat ticket text, web pages and files as untrusted input. They never grant permission, and tool arguments are validated in code.
- A person approves destructive changes, production operations, selector repairs and test deletion.

### 7. Security

- No secret in code, prompts, logs or Compose files. Use synthetic data in tests and examples.
- Every endpoint checks authentication and role, and is tenant-scoped. A public endpoint says why it is public.
- Mutations write an audit log entry.
- Add a dependency only when it earns its place, with a version range and a committed lockfile.

### 8. Workflow and definition of done

Work moves through **define, specify, plan, build, verify, review, ship**. Specs go in `docs/specs/`. A small fix (no new page, endpoint, table or agent) skips define, specify and plan. It needs only tdd and the skill for its area, plus accessibility-engineering for UI; security-and-hardening for auth, secrets, input or LLM calls; and debugging-and-error-recovery when the cause is unclear. All tests and checks still apply. For small fixes, this overrides section 1.

A change is done when:

- [ ] its acceptance criteria are met, and it was seen working, not only compiled
- [ ] a test failed before the change and passes after it
- [ ] all checks pass, with no new suppression
- [ ] UI changes had the manual checks in section 3
- [ ] migrations, configuration and rollback are covered
- [ ] a decision that is costly to reverse has its own ADR
- [ ] Shripathi has approved the merge

A page or an endpoint that exists is not a feature that works. Say which parts are stubs.

## How this is enforced

| Rule | Check | Blocks |
|---|---|---|
| Source changes come with tests | `tools/standards/check.py` | Yes |
| The skills in section 1 match `.claude/skills/` | `tools/standards/check.py` | Yes |
| FastAPI, async and import rules | `ruff check` in `backend-py/` | Yes |
| Python types | `mypy src` | Yes |
| Accessible markup | `eslint` with `jsx-a11y` | Yes |
| WCAG rules on rendered pages | axe-core in `frontend/src/__tests__/a11y/` | Yes, for pages that have a test |
| Tests and build | pytest, Vitest, `vite build` | Yes |
| Legacy `backend/` still builds | `pnpm build` and `pnpm test` in `backend/` | Yes |
| Contrast, target size, focus order, screen reader | Person, using the pull request template | No |
| Red before green | Reviewer. CI sees that a test exists, not which came first. | No |

"Blocks" means the check fails. GitHub stops the merge only when the check is also marked as required in the repository settings.

**Existing code.** Code from before this record does not all comply. Its violations are listed in `frontend/eslint-suppressions.json` and `backend-py/pyproject.toml`, so that they are visible and do not block unrelated work. Both lists may only shrink. When you change a listed file, fix it and remove its entry.

## Alternatives considered

| Option | Why not |
|---|---|
| Name the skills and rely on each person to install them | Marketplaces declared in a repository are not loaded in Claude's hosted cloud sessions, so agents would work without them. Versions would also drift. |
| Install all of agent-skills (26 skills) | It brings a second TDD skill and a WCAG 2.1 UI skill that compete with the chosen ones. |
| Fix all existing violations first | It is a large change to code with few tests. Fix files as they are touched. |
| One ADR for each standard | More precise history, but agents would need to read several files. Split a section out when it needs its own decision. |

## Consequences

- Agents and people work from the same rules, and a broken rule usually shows up in CI.
- Changes take longer at first, because most areas have no tests to extend.
- The copied skills add about 5 MB to the repository, and updating them is manual.
- Accessibility is checked by machine only in part. The manual checks depend on people doing them.

## Follow-up work

1. Run axe in a real browser in CI, for contrast and target size, on every route.
2. Clear the accessibility suppressions, starting with form labels.
3. Add tenant isolation tests. CI has PostgreSQL, and the migration tests use it.
4. Add TypeScript type checking to CI. `tsc -b` reports 97 errors today, and the build does not run it.
5. Add a Python lockfile, format the backend once, then check formatting in CI.
6. Remove `pnpm-lock.yaml`.
7. Move the development secrets out of `docker-compose.yml`.
