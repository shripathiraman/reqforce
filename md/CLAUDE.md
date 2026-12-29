# CLAUDE.md

> Describes the legacy NestJS setup. For current rules see [../CLAUDE.md](../CLAUDE.md) and [ADR 0001](../docs/adr/0001-development-standards.md).

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**ReqForge** — An AI-driven platform that ingests Jira tickets, generates test cases via LLM, evaluates their quality, and provides coverage intelligence. Three services communicate over Docker:

- **Backend**: NestJS 10 + PostgreSQL (TypeORM) + Redis/BullMQ — port 3000
- **Frontend**: React 19 + Vite + TanStack Query — port 5173
- **Eval Service**: FastAPI + DeepEval (Python) — port 8100

---

## Commands

### Backend (pnpm, inside `backend/`)

```bash
pnpm start:dev          # Watch mode dev server
pnpm build              # Compile TypeScript → dist/
pnpm lint               # ESLint with autofix
pnpm test               # Jest unit tests
pnpm test:watch         # Jest watch mode
pnpm test:cov           # Coverage report
pnpm test:e2e           # E2E suite (test/jest-e2e.json)
pnpm migration:generate -- --name MigrationName   # Generate migration from entity changes
pnpm migration:run      # Apply pending migrations
pnpm migration:revert   # Revert last migration
```

### Frontend (pnpm, inside `frontend/`)

```bash
pnpm dev                # Vite dev server (port 5173)
pnpm build              # Production build
pnpm lint               # ESLint
pnpm test               # Vitest run (single pass)
pnpm test:watch         # Vitest watch
pnpm test:ui            # Vitest UI dashboard
```

### Full Stack

```bash
docker-compose up -d              # Start redis + backend + eval-service + frontend
docker-compose up -d redis        # Start only Redis (for local backend dev)
```

### Environment Setup

```bash
cp backend/.env.example backend/.env   # Fill in DB, Redis, JWT, LLM API keys
```

Required `.env` fields: `DB_*`, `REDIS_*`, `JWT_SECRET`, `AES_ENCRYPTION_KEY`, `PRIMARY_PROVIDER`, `PRIMARY_API_KEY`.

---

## Architecture

### Backend Module Structure

NestJS modules are strictly feature-scoped. Each module owns its controller, service(s), entities, and DTOs. Key modules:

| Module | Role |
|---|---|
| `llm/` | Provider-agnostic LLM routing (OpenAI/Google/Groq) with budget checks and auto-fallback |
| `jira/` | Polling + webhook ingestion, dedup, project config — Jira tokens encrypted AES-256 in DB |
| `generator/` | BullMQ job queuing for async test case generation |
| `parser/` | LLM-driven parsing of Jira requirement text into structured data |
| `evaluation/` | Orchestrates calls to eval-service (DeepEval metrics) |
| `coverage/` | Test gap detection and coverage intelligence |
| `auth/` | JWT access (15 min) + refresh (7 days) tokens, bcrypt passwords |
| `common/` | Guards (`JwtAuthGuard`, `RolesGuard`), decorators (`@CurrentUser`, `@Public`, `@Roles`), global exception filter |

### LLM Service (`backend/src/llm/`)

- `LlmService` routes all calls through a single interface
- Checks budget before every call (`BudgetManagerService`)
- Falls back to `FALLBACK_PROVIDER` on error or budget exhaustion
- Call types: `simple` (parsing), `large` (test generation), `general`
- Token tracking stored per user + action type

### Async Job Processing

Generator uses BullMQ (`generation` queue). Worker pattern:

1. `GeneratorService.queueTickets()` enqueues jobs
2. `GeneratorWorkerProcessor` (decorated `@Processor('generation')`) runs jobs:
   - ParserService → LLM → structured requirement
   - GeneratorService → LLM → test cases
   - RequirementScoringService → quality score
3. Results saved to DB; WebSocket event emitted for real-time UI update

New workers follow the `*-worker.processor.ts` naming convention.

### Frontend Architecture

**Routing**: React Router v6. `AppLayout` wraps all protected routes. `ProtectedRoute` redirects to login; role checks use `AdminRoute`.

**State**:
- Server state → TanStack Query (v5). Query keys are centrally defined in `src/config/query-keys.config.ts`.
- Global client state → Context Providers composed in `App.tsx`: `AuthProvider`, `SocketProvider`, `NotificationProvider`, `FeatureFlagsProvider`, `ThemeProvider`.
- Real-time → `SocketProvider` listens to Socket.io events and calls `queryClient.invalidateQueries()` to trigger refetches.

**Data flow**: Page → custom hook (`useJira`, `useGenerationQueue`, etc.) → service (`services/*.service.ts`) → Axios client (`services/api.client.ts`, JWT header auto-injected).

**Forms**: React Hook Form + Zod schemas (`src/schemas/`).

### Eval Service (`eval-service/`)

Standalone FastAPI app. Backend calls it over HTTP (`http://eval-service:8100`). It runs DeepEval metrics (correctness, faithfulness, etc.) and returns scores. Results stored in `EvaluationRun`/`EvaluationResult` entities.

---

## Key Conventions

- **RBAC roles**: `admin`, `qa_lead`, `qa_tester`, `viewer`. Guard endpoints with `@Roles(Role.Admin)` and ensure `JwtAuthGuard` is applied (default via global guard; use `@Public()` to opt out).
- **Sensitive data**: Jira API tokens are always stored encrypted. Use `AES_ENCRYPTION_KEY` via the encryption utility in `common/`.
- **Database migrations**: Never use `synchronize: true` in production. Always generate and commit migrations when changing entities.
- **LLM calls**: Always go through `LlmService`, never call provider SDKs directly. Budget and fallback logic lives there.
- **Package manager**: Both `backend/` and `frontend/` use **pnpm**. Do not use npm or yarn.
