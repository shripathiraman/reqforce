# Architecture

What exists and what works, checked against the code on 2026-12-30. When you turn a stub into a feature, update its row in the same pull request.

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
| `identity/` | Login, sessions, users, profile, tenants, roles, encryption |
| `pipeline/` | Jira, parsing, scoring, generation, evaluation |
| `workspace/` | Test cases, templates, coverage, human review (HITL), exports |
| `platform/` | Settings, LLM calls, dashboard, notifications, token usage |
| `assistant/`, `audit/`, `health/` | Chatbot, audit log, health checks |
| `eval_runner/` | Command-line evaluation runs against a Langfuse dataset |

`frontend/src/`: `App.tsx` has every route. Data flows from `pages/` to `hooks/` to `services/`. `providers/` holds global client state.

Roles are `admin`, `qa_lead`, `qa_tester` and `viewer`. The screens and specs call them Admin, Lead BA, BA / QA and Viewer, see [User Management](specs/user-management.md). New accounts are `qa_tester`. Endpoints enforce roles with `require_roles(...)`.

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

The routing rules are in the [ticket processing spec](specs/ticket-processing.md#score).

## What works today

This table covers `backend-py/`. "Stub" means that the endpoint answers but the work does not happen.

| Area | State | Detail |
|---|---|---|
| Login, users, roles | Works | A session ends after 30 minutes without activity or after 8 hours, see the [spec](specs/sessions.md). "Forgot password" replies that an email was sent, but none is. "Remember me" on the sign-in page does nothing. |
| Test cases | Partial | List, edit (steps included), approve, reject and regenerate work. |
| Exports | Works | CSV and Excel with one row for each test step, a Gherkin `.feature` file with one scenario for each test case (not tried in a BDD tool), and JSON for the import into Zephyr Scale or Xray (the import itself was not tried). People choose the filters and fields. PDF is out of scope. People see only their own exports. |
| Quality rules | Works | One company standard plus rule sets that many projects share, see the [spec](specs/quality-rules.md). Tested with a fake provider only. |
| Settings, budgets | Partial | Saved. The AI settings and the budget apply to every AI call. AI keys are encrypted. Settings that the legacy backend saved are read until an admin saves new ones. Everyone who is signed in can read the feature flags. They show or hide parts of the web app and block nothing in the API. An open page reads them again when the person comes back to its window. An admin sets the name, icon and main colour for everyone, see the [spec](specs/branding.md). |
| Connector Settings | Works | One Jira account for everyone, and one panel for each project that lead BAs can fill in, see the [spec](specs/connector-settings.md). Tested with a fake Jira only. |
| Project access | Partial | BA / QAs and viewers see only the Jira projects and tickets they are assigned to. Other areas do not check it, see [Known traps](#known-traps). |
| Jira ticket sync | Works | Sync All, "Re-sync Selected", polling and webhooks download tickets, see the [spec](specs/jira-ticket-sync.md). Webhooks have no page and were tested with a fake Jira only. |
| AI calls | Partial | OpenAI, Groq and Google Gemini with fallback, budget limits, usage records and Langfuse, see the [spec](specs/llm-calls.md). Used by parsing, scoring, test generation, the Smart Helper and the test button on the AI settings page. Not tested against a real provider. |
| Parsing and scoring | Works | In the worker, with retries and routing, see the [spec](specs/ticket-processing.md). Tested with a fake provider and a fake Jira only. |
| Human review | Works | A ticket in review gets a reviewer and a deadline. A lead approves, rejects or asks for changes on the ticket or in the Review Queue, see the [spec](specs/requirement-review.md). |
| Test generation | Works | In the worker, after scoring, after a review or by a click, see the [spec](specs/test-generation.md). Tested with a fake provider only. |
| Evaluation | Works | After each generation and by a click, see the [spec](specs/test-evaluation.md). It compares words and asks no LLM. |
| Coverage | Partial | Counted live from tickets and test cases. The page shows a gap analysis only if the legacy backend saved one, because nothing here creates it. No page calls the `generate-missing` endpoint. |
| Smart Helper (chatbot) | Works | Answers questions from tickets, test cases, open reviews and the person's AI budget, see the [spec](specs/smart-helper.md). It changes nothing. Tested with a fake provider only. The floating chat window has no button that opens it. |
| Audit log | Works | Records what people change, see the [spec](specs/audit-log.md). |
| Live updates | Stub | Socket.IO accepts connections, but no feature sends an event. |
| Langfuse | Partial | Startup setup and `eval_runner` exist. Not tested against a live Langfuse. |

The worker has five tasks. `poll_jira_projects` downloads tickets from Jira. `process_ticket` parses, scores and routes one ticket, `rescore_ticket` only scores it, and `generate_tests` writes its test cases. `expire_stale_hitl_reviews` ends the reviews that nobody decided in time.

## Known traps

- **`alembic revision --autogenerate` proposes to drop indexes.** The SQLAlchemy models do not declare 30 indexes, 5 unique constraints and 1 check that exist in the database. Remove those lines from a generated migration.
- **Tenant isolation is not enforced.** The API sets `app.current_tenant_id` on each session, but the database has no row-level security policies, and most queries do not filter by tenant.
- **Project access covers `/jira`, parsing, scoring and generation only.** Test cases, coverage, dashboard and other endpoints that take a ticket ID do not check project membership. The rule is in `pipeline/jira/dependencies.py`.
- **Event names do not match.** The API would send `notification` on the `/notifications` namespace. The web app listens for `notification:new` on the default one.
- **Secrets in code.** `docker-compose.yml`, the `jwt_secret` default in `config.py` and the monitoring page's Langfuse login are development values.
