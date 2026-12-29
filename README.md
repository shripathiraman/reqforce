# ReqForce

ReqForce takes requirements from Jira, scores their quality, generates test cases from them and evaluates the result, with a person approving the steps that matter. It is growing into a platform of about 13 testing agents.

The code and packages use the older name `reqforge`.

> **Status: in migration.** The backend is moving from NestJS (`backend/`) to FastAPI (`backend-py/`). The screens and the data API work. The AI pipeline does not run on FastAPI yet: nothing there calls an LLM or syncs tickets from Jira. See [what works today](docs/architecture.md#what-works-today).

## Run it locally

You need Docker, Node 22 and Python 3.12.

**First time only: create the database tables.** The FastAPI migrations do not create them yet, so the legacy backend has to.

```bash
# Compose expects this file, but *.sql is ignored by git
mkdir -p docker && echo 'CREATE DATABASE langfuse;' > docker/postgres-init.sql

# Wait until the log says "Nest application successfully started"
docker compose --profile legacy up -d --build backend
docker compose logs -f backend

# Port 3000 is shared with the FastAPI backend
docker compose stop backend eval-service
```

**Start the app:**

```bash
docker compose up -d --build
```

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
npm run dev:all                               # API on 3000, web app on 5173
```

Stop the `backend-py` and `frontend` containers first if they are running. Storing a Jira token needs `AES_ENCRYPTION_KEY` (64 hex characters) in `backend-py/.env`. All settings are in [`backend-py/src/config.py`](backend-py/src/config.py).

## Checks

```bash
cd backend-py && ruff check . && mypy src && pytest
cd frontend && npm run lint && npm test && npm run build
```

CI runs the same checks on every pull request.

## Documentation

| Document | Read it for |
|---|---|
| [ADR 0001](docs/adr/0001-development-standards.md) | How we build: skills, tests first, WCAG 2.2 AA, definition of done |
| [Architecture](docs/architecture.md) | How the parts fit, what works and what is a stub |
| [Legacy behaviour](docs/legacy-behaviour.md) | The rules in `backend/` that FastAPI must match before it is removed |
| [CLAUDE.md](CLAUDE.md) | Instructions for AI agents |

Specs for new features go in `docs/specs/`. Decisions that are costly to reverse get an ADR in `docs/adr/`.
