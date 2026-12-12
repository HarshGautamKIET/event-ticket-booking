# Event Ticket Booking

A full-stack ticket booking application built for the Incubyte TDD assessment. Attendees can find events, book tickets, and cancel before an event starts. Administrators can publish events, update details, add seats, and delete events without booking history.

The API is Python/FastAPI with PostgreSQL, SQLAlchemy, and Alembic. The frontend is React, TypeScript, Vite, and Tailwind. Docker Compose runs PostgreSQL, the API, and an Nginx-served production frontend.

![Upcoming events](docs/screenshots/events-desktop.png)

## Run with Docker

Requirements: Docker with Compose, and Python 3.12+ for the optional environment setup helper.

On the current development machine, the application is already running and its generated admin credentials are stored in the ignored `.local/admin.json` file. That file is never included in Git or the Docker image.

```sh
python scripts/setup_env.py
docker compose up -d --build --wait
docker compose exec api python -m app.cli seed-demo
docker compose exec -it api python -m app.cli create-admin --email admin@example.com --name "Event Admin"
```

The admin command prompts for a password of at least 10 characters. It refuses to overwrite or promote an existing account. For unattended local setup, it can read `BOOKING_ADMIN_PASSWORD` from its environment.

- Application: http://localhost:8080
- Interactive API documentation: http://localhost:8000/docs
- API health: http://localhost:8000/api/health

Create an attendee account using the registration form. There are no built-in passwords. Demo seeding creates six fictional events and can be repeated without duplicating them. It does not create users.

If Python is unavailable, copy `.env.example` to `.env` and replace `JWT_SECRET` with a securely generated random secret of at least 32 characters before starting Compose. The helper generates a secret automatically and never overwrites an existing `.env`.

PostgreSQL development data lives in the `postgres_data` Docker volume. `docker compose down` stops the app while retaining that volume. Ports are bound to the local machine. The database username/password in Compose are local development defaults.

## Run the backend and frontend locally

Requirements: Python 3.12+, [uv](https://docs.astral.sh/uv/getting-started/installation/), Node.js 22.12+, npm, and Docker for PostgreSQL. The project was verified with Python 3.13, PostgreSQL 17, and Node 22 in Docker.

From the repository root:

```sh
python scripts/setup_env.py
docker compose --profile test up -d db test-db --wait
uv sync --frozen
uv run alembic upgrade head
uv run python -m app.cli seed-demo
uv run python -m app.cli create-admin --email admin@example.com --name "Event Admin"
uv run uvicorn app.main:app --reload
```

In another terminal:

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` requests to port 8000. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution policy blocks the `.ps1` wrappers.

If the Docker API is already using port 8000, stop it before running Uvicorn locally: `docker compose stop api web`.

## Tests and checks

```sh
docker compose --profile test up -d test-db --wait
uv run pytest --cov=app --cov-report=term-missing
uv run ruff check app tests migrations scripts
uv run ruff format --check app tests migrations scripts
cd frontend
npm test
npm run build
npx prettier --check src vite.config.ts playwright.config.ts e2e
```

Backend tests use real PostgreSQL connections. They require `TEST_DATABASE_URL` to name a database ending in `_test` and create a random schema for each test session. They never truncate the development database. The migration test creates another isolated schema, upgrades to head, checks model/schema agreement, downgrades to base, and upgrades again.

To run browser tests, start the Docker application, seed the demo events, and provision an admin. Set `E2E_ADMIN_EMAIL` and `E2E_ADMIN_PASSWORD` in your terminal, then run:

```sh
cd frontend
npx playwright install chromium
npm run test:e2e
```

`E2E_BASE_URL` defaults to `http://localhost:8080`. Set `E2E_BROWSER_CHANNEL=chrome` to use an installed Google Chrome instead of downloading Chromium. Browser tests create attendee accounts and a cancelled booking in the target local database; use a disposable instance when a clean dataset matters. Admin coverage is skipped unless the admin credentials are supplied. CI supplies them and runs all three browser tests.

Results: [test report](docs/test-report.md), [JUnit results](docs/test-results.xml), [coverage XML](docs/coverage.xml), and [TDD record](docs/tdd.md). GitHub Actions defines backend, frontend, and browser jobs; the workflow has not been run on a remote repository during this session.

## API

Register and login accept JSON. Supply `Authorization: Bearer <access_token>` for every event and booking endpoint. Money is serialized as decimal strings. Event timestamps must include a UTC offset, for example `2027-06-01T18:30:00+05:30`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register an attendee |
| POST | `/api/auth/login` | Public | Receive an expiring JWT |
| GET | `/api/auth/me` | Signed in | Read the current profile |
| POST | `/api/events` | Admin | Create an event |
| GET | `/api/events` | Signed in | List upcoming events |
| GET | `/api/events/search` | Signed in | Filter upcoming events |
| GET | `/api/events/{id}` | Signed in | Read event details |
| PUT | `/api/events/{id}` | Admin | Replace editable event fields |
| DELETE | `/api/events/{id}` | Admin | Delete an unbooked event |
| POST | `/api/events/{id}/add-seats` | Admin | Add `{ "seats": 50 }` |
| POST | `/api/events/{id}/book` | Signed in | Book `{ "tickets": 2 }` |
| GET | `/api/bookings/me` | Signed in | List the current user's bookings |
| POST | `/api/bookings/{id}/cancel` | Owner | Cancel a future booking |

Search parameters: `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price`, `limit`, `offset`. Name and venue searches are case-insensitive literal substrings. Filters combine with AND; date and price boundaries are inclusive. Categories are `concert`, `conference`, `sports`, and `theatre`. Lists default to 24 results, with a maximum of 100 per request.

Example event body:

```json
{
  "event_code": "LIVE-2027",
  "name": "Evening Concert",
  "venue": "Riverfront Hall",
  "category": "concert",
  "starts_at": "2027-06-01T18:30:00+05:30",
  "ticket_price": "1250.50",
  "seats_available": 100
}
```

Invalid input returns 422, missing/expired authentication 401, insufficient privileges 403, missing resources 404, and business-rule conflicts 409. A cancellation request for another user's booking returns 404.

## Design and correctness

The code uses separate schemas, route handlers, and booking services without a generic repository abstraction. SQLAlchemy sessions are scoped to requests. Alembic migrations define database constraints and indexes explicitly.

Booking locks the event row with `SELECT FOR UPDATE`, checks time and availability after obtaining the lock, then stores the booking and seat decrement in one transaction. Cancellation takes locks in the same event-first order, checks ownership and status, and restores inventory once. Event edits and seat additions take the same event lock. Tests use simultaneous requests through separate connections to check these interactions.

Ticket prices and booking totals use Decimal/NUMERIC. A booking stores its total at booking time; later event price changes do not alter it. The frontend computes ticket totals using integer minor units. Event codes are normalized to uppercase and protected by a database unique constraint. Email addresses are normalized to lowercase. Passwords use Argon2id, and public registration cannot set an admin role.

JWTs expire after 60 minutes by default and are kept in memory by the SPA. Refreshing the browser requires logging in again. Logout clears the frontend session; issued tokens remain valid until expiry. All displayed prices use INR, and timestamps use the browser's local timezone. There is no payment collection, reserved seating, password reset, or email delivery in this assessment scope.

Admin event lists show upcoming events. Events with any booking history cannot be deleted. Admin seat editing replaces current availability, while Add seats increments it atomically. Further assumptions are recorded in [requirements and decisions](docs/decisions.md).

Useful references used during implementation: [FastAPI JWT authentication](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/), [SQLAlchemy SELECT and locking](https://docs.sqlalchemy.org/en/21/core/selectable.html), and [Tailwind's Vite integration](https://tailwindcss.com/docs/installation/using-vite).

## Screenshots

| Event discovery | Booking and administration |
| --- | --- |
| [Desktop events](docs/screenshots/events-desktop.png) | [Booking confirmation dialog](docs/screenshots/booking-dialog.png) |
| [Mobile events](docs/screenshots/events-mobile.png) | [My bookings](docs/screenshots/my-bookings.png) |
| [Desktop login](docs/screenshots/login-desktop.png) | [Admin events](docs/screenshots/admin-events.png) |
| [Mobile login](docs/screenshots/login-mobile.png) | |

These are screenshots of the running application with fictional seed data, not design mockups.

## My AI Usage

OpenAI Codex was used throughout this implementation: interpreting the assessment, planning the data model, writing failing tests, implementing the API and React interface, diagnosing environment issues, formatting code, running tests, and preparing documentation. The `design-taste-frontend` skill informed interface accessibility and visual consistency. Official documentation was consulted for authentication, database locking, and Tailwind setup.

The test-first commits preserve real red/green stages, rather than reconstructing a development history after implementation. AI made it practical to cover concurrent inventory changes and complete the frontend in the same session. Its output still needed executable checks: live PostgreSQL tests, production builds, browser flows, schema comparisons, and visual inspection. Passing those checks is evidence for the behaviors tested, not a claim that generated code needs no review. The project owner should review the implementation and write their own personal reflection before submission; no human review is claimed here.

At the project owner's explicit request, code contains no comments and 3 of the 10 commits include an AI co-author trailer. The assessment instead asks for a trailer on every AI-assisted commit. The 30% convention does not mean AI assistance was limited to those commits; it is a documented deviation from the assessment.

An exact export of the user-visible AI conversation still needs to be added to `prompts/`. The native Codex session file includes internal data and is not suitable for direct publication. See [conversation export instructions](prompts/README.md). This README is not a replacement for that required history.

## Submission

This is a fresh Git repository. After reviewing the project and adding the exact conversation export, commit that file explicitly, since exports are ignored by default:

```sh
git add -f prompts/your-export-file
git commit -m "docs: include assessment conversation export"
git bundle create your-full-name.bundle --all
git bundle verify your-full-name.bundle
```

Alternatively, publish the repository to a Git hosting account and submit the public link. No remote repository or public deployment is created automatically.
