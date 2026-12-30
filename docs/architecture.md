# Architecture

What exists and what works, checked against the code on 2026-12-29. When you turn a stub into a feature, update its row in the same pull request.

## Services

| Service | Code | Port | Role |
|---|---|---|---|
| Web app | `frontend/` | 5173 | React, TypeScript, Vite |
| API | `backend-py/` | 3000 | FastAPI under `/api/v1`, plus Socket.IO |
| Worker and scheduler | `backend-py/src/celery_app.py` | | Celery worker and beat |
| PostgreSQL 16 | | 5434 | Application data and Langfuse data |
| Redis 7 | | 6379 | Cache, Celery broker and results |
| Langfuse 2 | | 3001 | Prompts, traces and evaluation scores |
| Legacy API | `backend/` | 3000 | NestJS. Compose profile `legacy` only. |
| Legacy evaluator | `eval-service/` | 8100 | Compose profile `legacy` only |

`generate_user_stories.js` is also legacy. It holds the 140 original user stories and their acceptance criteria.

## Code map

`backend-py/src/`:

| Package | Contents |
|---|---|
| `identity/` | Login, users, profile, tenants, roles, encryption |
| `pipeline/` | Jira, parsing, scoring, workflow, generation, evaluation |
| `workspace/` | Test cases, templates, coverage, human review (HITL), exports |
| `platform/` | Settings, project scoring config, dashboard, notifications, token usage |
| `assistant/`, `audit/`, `health/` | Chatbot, audit log, health checks |
| `eval_runner/` | Command-line evaluation runs against a Langfuse dataset |

`frontend/src/`: `App.tsx` has every route. Data flows from `pages/` to `hooks/` to `services/`. `providers/` holds global client state.

Roles are `admin`, `qa_lead`, `qa_tester` and `viewer`. New accounts are `qa_tester`. Endpoints enforce roles with `require_roles(...)`.

## Target pipeline

```mermaid
flowchart LR
  Jira --> Parse --> Score
  Score -->|high| Generate
  Score -->|middle| Review[Human review]
  Score -->|low| Rejected
  Review -->|approved| Generate
  Review -->|rejected| Rejected
  Generate --> Evaluate --> Approve[Human approval] --> Export
```

The routing rules are in [legacy behaviour](legacy-behaviour.md).

## What works today

This table covers `backend-py/`. "Stub" means that the endpoint answers but the work does not happen.

| Area | State | Detail |
|---|---|---|
| Login, users, roles | Works | "Forgot password" replies that an email was sent, but none is. |
| Test cases | Partial | List, edit, approve and reject work. Regenerate is a stub. |
| Exports | Partial | CSV and Excel work. PDF and Zephyr requests produce a CSV. Filters are stored but not applied. |
| Settings, budgets, templates, project scoring config | Partial | Saved and versioned, but no pipeline step reads them. |
| Jira connection | Partial | The connection test, project metadata and prompt preview call Jira. |
| Project access | Partial | Testers and viewers see only the Jira projects and tickets they are assigned to. Other areas do not check it, see [Known traps](#known-traps). |
| Jira ticket sync | Partial | Sync All and polling download tickets, see the [spec](specs/jira-ticket-sync.md). "Resync selected", "Process selected" and webhooks import nothing. |
| Parsing | Stub | Copies the ticket's own fields. No LLM. |
| Scoring | Stub | Three presence checks worth 3 points each. Ignores the project's rules, and does not route the ticket. |
| Workflow | Stub | Start saves a row at `extract` / `running`, and nothing advances it. |
| Human review | Partial | Decisions are saved. Nothing creates reviews, and expiry does nothing. |
| Test generation | Stub | Jobs are saved as `queued`, but no worker is sent the job. |
| Evaluation | Partial | Runs in the request with word-overlap heuristics, not an LLM. |
| Coverage | Partial | Counted live from tickets and test cases. The page shows a gap analysis only if the legacy backend saved one, because nothing here creates it. The `generate-missing` endpoint is a stub that no page calls. |
| Chatbot | Stub | Saves the message and returns a fixed reply. |
| Audit log | Partial | Only login events are recorded. |
| Live updates | Stub | Socket.IO accepts connections, but no feature sends an event. |
| Langfuse | Partial | Startup setup and `eval_runner` exist. Not tested against a live Langfuse. |

The worker has two tasks. `poll_jira_projects` downloads tickets from Jira. `expire_stale_hitl_reviews` returns zero without doing anything.

## Known traps

- **`alembic revision --autogenerate` proposes to drop indexes.** The SQLAlchemy models do not declare 30 indexes, 5 unique constraints and 1 check that exist in the database. Remove those lines from a generated migration.
- **Tenant isolation is not enforced.** The API sets `app.current_tenant_id` on each session, but the database has no row-level security policies, and the queries do not filter by tenant.
- **Project access stops at `/jira`.** Test cases, coverage, dashboard, scoring, parsing, generation and other endpoints that take a ticket ID do not check project membership. The rule is in `pipeline/jira/dependencies.py`.
- **Endpoints without login.** `/evaluation/evaluate` and `/evaluation/evaluate/batch` are open. The Jira webhook receiver does not check its secret.
- **`DEEPEVAL_ENABLED=true` is misleading.** With DeepEval installed, results are labelled `deepeval`, but the scores still come from the heuristics.
- **Event names do not match.** The API would send `notification` on the `/notifications` namespace. The web app listens for `notification:new` on the default one.
- **Secrets in code.** `docker-compose.yml`, the `jwt_secret` default in `config.py` and the monitoring page's Langfuse login are development values.
