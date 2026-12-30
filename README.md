# Qyntra

*Engineering Quality with Intelligence.*

Qyntra takes requirements from Jira, scores their quality, generates test cases from them and evaluates the result, with a person approving the steps that matter. It is growing into a platform of about 13 testing agents.

People see the name Qyntra. The repository keeps the project name ReqForce, and packages, the database and containers keep the older name `reqforge`.

> **Status: in migration.** The backend is moving from NestJS (`backend/`) to FastAPI (`backend-py/`). The screens, the data API and the download of Jira tickets work. The AI pipeline does not run on FastAPI yet: nothing there calls an LLM. See [what works today](docs/architecture.md#what-works-today).

## Run it locally

You need Docker, Node 22 and Python 3.12.

```bash
# First time only. Compose expects this file, but *.sql is ignored by git
mkdir -p docker && echo 'CREATE DATABASE langfuse;' > docker/postgres-init.sql

docker compose up -d --build
```

The `migrate` service creates or updates the database tables before the API starts. If it fails, read `docker compose logs migrate`.

| Address | What |
|---|---|
| http://localhost:5173 | Web app |
| http://localhost:3000/api/docs | API reference |
| http://localhost:3001 | Langfuse |

**Make yourself an admin.** Register in the web app, run this, then log in again:

```bash
docker compose exec postgres psql -U reqforge -c "UPDATE users SET role = 'admin' WHERE email = 'you@example.com'"
```

The passwords and keys in `docker-compose.yml` are for local development only. Do not deploy with them.

### Work on the code without rebuilding containers

```bash
npm install && npm run redis:up               # PostgreSQL and Redis
(cd backend-py && pip install -e '.[dev]')
(cd frontend && npm ci)
(cd backend-py && alembic upgrade head)       # Creates or updates the tables
npm run dev:all                               # API on 3000, web app on 5173
```

Stop the `backend-py` and `frontend` containers first if they are running. Storing a Jira token needs `AES_ENCRYPTION_KEY` (64 hex characters) in `backend-py/.env`. All settings are in [`backend-py/src/config.py`](backend-py/src/config.py).

## Checks

```bash
cd backend-py && ruff check . && mypy src && pytest
cd frontend && npm run lint && npm test && npm run build
cd backend && pnpm install && pnpm build && pnpm test    # Legacy, only when you change it
```

The migration tests need PostgreSQL (`npm run redis:up`) and are skipped without it. CI runs the same checks on every pull request, with PostgreSQL.

## Documentation

| Document | Read it for |
|---|---|
| [ADR 0001](docs/adr/0001-development-standards.md) | How we build: skills, tests first, WCAG 2.2 AA, definition of done |
| [Architecture](docs/architecture.md) | How the parts fit, what works and what is a stub |
| [Legacy behaviour](docs/legacy-behaviour.md) | The rules in `backend/` that FastAPI must match before it is removed |
| [CLAUDE.md](CLAUDE.md) | Instructions for AI agents |

Specs for new features go in `docs/specs/`. Decisions that are costly to reverse get an ADR in `docs/adr/`.
