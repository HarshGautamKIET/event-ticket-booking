# Event Tickets

[![Tests](https://github.com/HarshGautamKIET/event-ticket-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/HarshGautamKIET/event-ticket-booking/actions/workflows/ci.yml)

A full-stack event ticket booking system, built test-first for the Incubyte TDD kata. Attendees discover upcoming concerts, conferences, sports and theatre events, book tickets, and cancel before the event starts. Administrators publish and edit events, add seats, and remove events that have no booking history.

- **Backend:** Python 3.13, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 17, JWT authentication
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query
- **Quality:** 83 backend tests (98.6% coverage) against real PostgreSQL, 6 React tests, 3 Playwright browser journeys, GitHub Actions CI

![Upcoming events](docs/screenshots/events-desktop.png)

There is no public deployment. The screenshots in this README are taken from the running application with fictional demo data, so you can see the full product without running it.

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Run it locally](#run-it-locally)
- [Tests](#tests)
- [API reference](#api-reference)
- [Business rules](#business-rules)
- [Design decisions](#design-decisions)
- [Project structure](#project-structure)
- [Development process](#development-process)
- [My AI Usage](#my-ai-usage)

## Features

**Attendees**

- Register and log in. Sessions use expiring JWTs.
- Browse upcoming events as cards showing category, date, venue, price, and live seat count.
- Search by name and venue, and filter by category, date range, and price range.
- Book tickets from a dialog that validates the quantity and shows the exact total before confirming.
- The Book button is disabled when an event is sold out or has already started.
- See all bookings with status, reference, total, and booking time, and cancel any confirmed booking before the event starts.

**Administrators**

- Create, edit, and delete events from a management table.
- Add seats to an event without replacing its current availability.
- Events that have booking history cannot be deleted, which preserves attendees' records.

## Screenshots

All screenshots show the real application running locally with fictional demo data.

| Discover events | Search and filter |
| --- | --- |
| ![Events grid](docs/screenshots/events-desktop.png) | ![Filtered events](docs/screenshots/events-filtered.png) |

| Choose tickets | Booking confirmed |
| --- | --- |
| ![Booking dialog](docs/screenshots/booking-dialog.png) | ![Booking confirmation](docs/screenshots/booking-confirmed.png) |

| My bookings | Cancel a booking |
| --- | --- |
| ![My bookings](docs/screenshots/my-bookings.png) | ![Cancellation dialog](docs/screenshots/cancel-dialog.png) |

| Admin: manage events | Admin: add an event | Admin: add seats |
| --- | --- | --- |
| ![Admin table](docs/screenshots/admin-events.png) | ![Create event form](docs/screenshots/admin-create.png) | ![Add seats dialog](docs/screenshots/admin-add-seats.png) |

| Log in | Register |
| --- | --- |
| ![Login](docs/screenshots/login-desktop.png) | ![Registration](docs/screenshots/register-desktop.png) |

**Mobile (390 px)**

| Login | Events | Bookings |
| --- | --- | --- |
| ![Mobile login](docs/screenshots/login-mobile.png) | ![Mobile events](docs/screenshots/events-mobile.png) | ![Mobile bookings](docs/screenshots/my-bookings-mobile.png) |

## Run it locally

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) with Compose
- Python 3.12 or newer
- For running the backend and frontend outside Docker: [uv](https://docs.astral.sh/uv/getting-started/installation/), Node.js 22.12 or newer, and npm

```sh
git clone https://github.com/HarshGautamKIET/event-ticket-booking.git
cd event-ticket-booking
python scripts/setup_env.py
```

`setup_env.py` creates `.env` from `.env.example` with a freshly generated `JWT_SECRET`. It never overwrites an existing `.env`. Without Python, copy `.env.example` to `.env` and set `JWT_SECRET` to a random string of at least 32 characters.

### Option A: everything in Docker

```sh
docker compose up -d --build --wait
docker compose exec api python -m app.cli seed-demo
docker compose exec -it api python -m app.cli create-admin --email admin@example.com --name "Event Admin"
```

| Service | URL |
| --- | --- |
| Web application | http://localhost:8080 |
| API documentation (Swagger UI) | http://localhost:8000/docs |
| Health check | http://localhost:8000/api/health |

`seed-demo` adds six fictional upcoming events and is safe to re-run. `create-admin` prompts for a password of at least 10 characters. It refuses to overwrite or promote an existing account; set `BOOKING_ADMIN_PASSWORD` to run it non-interactively. Attendees register through the web form, and there are no built-in accounts.

`docker compose down` stops the stack. Data persists in the `postgres_data` volume.

### Option B: backend and frontend in development mode

Start PostgreSQL in Docker (the development database plus a separate test database), then run the API:

```sh
docker compose --profile test up -d db test-db --wait
uv sync --frozen
uv run alembic upgrade head
uv run python -m app.cli seed-demo
uv run python -m app.cli create-admin --email admin@example.com --name "Event Admin"
uv run uvicorn app.main:app --reload
```

In a second terminal, run the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies `/api` requests to the API on port 8000. If the Docker API is already using port 8000, stop it first with `docker compose stop api web`. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if the execution policy blocks npm's `.ps1` wrappers.

### Configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection for the application |
| `TEST_DATABASE_URL` | PostgreSQL database for tests; its name must end in `_test` |
| `JWT_SECRET` | Token signing secret, at least 32 characters |
| `ACCESS_TOKEN_MINUTES` | Token lifetime, 60 by default |
| `CORS_ORIGINS` | JSON list of allowed browser origins |

## Tests

```sh
# Backend: API, business rules, concurrency, and migrations against real PostgreSQL
docker compose --profile test up -d test-db --wait
uv run pytest --cov=app --cov-report=term-missing
uv run ruff check app tests migrations scripts
uv run ruff format --check app tests migrations scripts

# Frontend: component tests, type-check, and production build
cd frontend
npm test
npm run build
npx prettier --check src vite.config.ts playwright.config.ts e2e
```

**Latest results:** 83 backend tests passed with 98.62% statement coverage (the suite enforces a 90% minimum). 6 React tests passed, and the 3 Playwright browser journeys passed. See the [test report](docs/test-report.md), [JUnit XML](docs/test-results.xml), and [coverage XML](docs/coverage.xml).

Backend tests use real PostgreSQL connections, not mocks or SQLite. Each test session creates its own randomly named schema in the `_test` database and never touches development data. The migration test upgrades a fresh schema to head, compares it with the SQLAlchemy models, downgrades to base, and upgrades again. Concurrency tests fire simultaneous requests over separate connections, such as two attendees competing for the last seats.

**Browser tests.** Start the Docker stack, seed demo events, create an admin, then:

```sh
cd frontend
npx playwright install chromium
E2E_ADMIN_EMAIL=admin@example.com E2E_ADMIN_PASSWORD=<password> npm run test:e2e
```

`E2E_BASE_URL` defaults to `http://localhost:8080`. Set `E2E_BROWSER_CHANNEL=chrome` to use an installed Chrome. The browser tests create attendee accounts in the target database, and they also save screenshots into `docs/screenshots/`, so don't commit those images after a local run.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs the backend, frontend, and browser jobs on every push and pull request.

## API reference

Every event and booking endpoint requires `Authorization: Bearer <access_token>`. Money is serialized as a decimal string. Timestamps must include a UTC offset, for example `2027-06-01T18:30:00+05:30`.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register an attendee |
| POST | `/api/auth/login` | Public | Exchange credentials for a JWT |
| GET | `/api/auth/me` | Signed in | Current user's profile |
| POST | `/api/events` | Admin | Create an event |
| GET | `/api/events` | Signed in | List upcoming events |
| GET | `/api/events/search` | Signed in | Search upcoming events |
| GET | `/api/events/{id}` | Signed in | Event details |
| PUT | `/api/events/{id}` | Admin | Update an event |
| DELETE | `/api/events/{id}` | Admin | Delete an event without bookings |
| POST | `/api/events/{id}/add-seats` | Admin | Add seats, for example `{ "seats": 50 }` |
| POST | `/api/events/{id}/book` | Signed in | Book tickets, for example `{ "tickets": 2 }` |
| GET | `/api/bookings/me` | Signed in | Current user's bookings |
| POST | `/api/bookings/{id}/cancel` | Booking owner | Cancel a booking |

**Search parameters:** `name`, `venue`, `category`, `date_from`, `date_to`, `min_price`, `max_price`, `limit` (default 24, maximum 100), `offset`. Name and venue match case-insensitive substrings. Filters combine with AND, and range bounds are inclusive. Categories are `concert`, `conference`, `sports`, and `theatre`.

**Status codes:** 422 for invalid input, 401 for a missing or expired token, 403 when an attendee calls an admin endpoint, 404 for a missing resource, and 409 for a business-rule conflict. Cancelling someone else's booking returns 404, so booking ids cannot be probed.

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

The interactive Swagger documentation at `/docs` lists every schema and validation rule.

## Business rules

| Rule | Implementation |
| --- | --- |
| Unique event code | Codes are normalized to uppercase and protected by a database unique constraint. Duplicates on create or update return 409 with a clear message. |
| Valid ticket count | Must be a whole number of at least 1 and no more than the seats available. Strict validation rejects `2.5` and `"3"`. Seats are unchanged on rejection. |
| No past events | Booking an event that has already started returns 409. |
| Booking record | Stores the user, event, ticket count, total price, booking time, and status (`confirmed` or `cancelled`). |
| Price snapshot | The total is computed at booking time. Later price changes do not alter it. |
| Cancellation | Only the owner can cancel, only before the event starts, and only once. Cancelling returns the tickets to the event's availability. |

## Design decisions

- **Concurrency.** Every operation that changes seat inventory, including booking, cancellation, editing, and adding seats, first locks the event row with `SELECT ... FOR UPDATE` and only then checks availability. All operations lock the event before the booking, so concurrent requests cannot deadlock. The decrement and the booking insert happen in one transaction.
- **Money.** Prices use `Decimal` in Python and `NUMERIC` in PostgreSQL. The frontend computes totals in integer paise using `BigInt`, never floating point.
- **Security.** Passwords are hashed with Argon2id. Login runs a hash verification even for unknown emails so response time does not reveal which accounts exist. Public registration cannot create an admin. Admins are created only through the CLI. JWTs are kept in memory in the browser, so refreshing the page requires logging in again.
- **Layering.** Pydantic schemas validate input, routers handle HTTP concerns, and services hold transactional booking and event logic. There is no generic repository layer, because SQLAlchemy sessions already provide one.
- **Frontend styling.** Tailwind design tokens (colours, fonts, breakpoints) live in `@theme`. Shared patterns such as buttons, form fields, and category colours are Tailwind component classes. Everything else is written as utility classes in the JSX.
- **Accessibility.** The UI has labelled form fields, native `<dialog>` modals with focus return, a skip link, visible focus rings, 44 px touch targets, and reduced-motion support.
- **Out of scope.** Payments, seat maps, password reset, and email delivery. Prices are shown in INR and times in the browser's timezone.

More detail is in [requirements and decisions](docs/decisions.md) and the [interface notes](docs/design.md).

## Project structure

```
app/
  main.py            FastAPI application and router registration
  routers/           HTTP endpoints: auth, events, bookings
  services/          Transactional event and booking logic
  models.py          SQLAlchemy models and database constraints
  schemas.py         Request validation and response shapes
  security.py        Argon2 hashing and JWT handling
  cli.py             create-admin and seed-demo commands
migrations/          Alembic migrations
tests/               Pytest suites (API, concurrency, migrations)
frontend/
  src/pages/         Events, bookings, admin, and auth screens
  src/components.tsx Shared form fields, dialogs, and states
  src/styles.css     Tailwind theme and component classes
  e2e/               Playwright browser journeys
docs/                Test report, TDD record, decisions, screenshots
prompts/             AI chat history
```

## Development process

The project was built with test-driven development, and the commit history shows each red/green step:

| Red (failing tests) | Green (implementation) |
| --- | --- |
| `test: specify registration and JWT authentication behavior` | `feat: add persistent accounts and expiring JWT authentication` |
| `test: cover event administration, filters, and permissions` | `feat: implement protected event management and search` |
| `test: specify booking, cancellation, and concurrent inventory rules` | `feat: book and cancel tickets with transactional inventory locks` |
| `test: define registration, discovery, booking, and cancellation UI flows` | `feat: deliver responsive attendee and admin booking workflows` |

The red-stage failures recorded for each step are in [docs/tdd.md](docs/tdd.md). Refactor commits followed once tests were green: standardizing the source, documenting modules, and moving the frontend to Tailwind utilities. The Tailwind refactor was checked by capturing every element's computed styles and size in 14 UI states at 1440 px and 390 px, before and after. No element's position or size changed.

## My AI Usage

### Tools

- **OpenAI Codex** built the first implementation: requirement analysis, data model planning, the failing test suites, the API and React interface, debugging environment issues, and the first version of the documentation. The `design-taste-frontend` skill informed accessibility and visual consistency.
- **Claude Code (Anthropic Claude)** handled the review and finishing pass:
  - Audited the repository against every requirement in the assessment brief and ran the full test suites.
  - Wrote docstrings and comments for the backend and frontend, with a subagent working on the Python modules.
  - Migrated the hand-written CSS to Tailwind, with an automated computed-style comparison to show the design was unchanged.
  - Built an isolated demo database and scripted the README screenshots.
  - Rewrote this README and published the repository.

### Who did what

AI tools wrote the code, tests, and documentation. My work was deciding what to build, directing the tools through prompts, and reviewing what they produced, then asking for changes or rejecting output that didn't meet the brief.

| Area | My part | AI's part |
| --- | --- | --- |
| Requirements and scope | Read the brief and chose the stack (FastAPI, PostgreSQL, React, Tailwind), the scope, and trade-offs such as INR pricing and blocking deletion of events with bookings | Codex turned the brief into a requirements list in [docs/decisions.md](docs/decisions.md) |
| Backend API and database | Prompted each feature against the brief's rules and reviewed the result | Codex wrote the routes, services, models, migrations, and seat-locking logic |
| Tests (TDD) | Prompted the red/green sequence and reviewed the tests against the business rules | Codex wrote the failing tests first, then the code that makes them pass |
| Frontend | Specified the pages and behaviour (Book button rules, My bookings, admin forms) and reviewed the UI | Codex built the React app. Claude Code moved the styling to Tailwind and proved nothing visual changed |
| Code documentation | Asked for comments after the audit flagged their absence | Claude Code wrote the docstrings and comments |
| Review against the brief | Asked for a full audit and chose which gaps to fix | Claude Code checked every requirement, ran all test suites, and listed the gaps |
| README, screenshots, publishing | Decided what the README must show, asked for demo-data screenshots, set the commit-attribution policy, and chose to publish publicly | Claude Code wrote the README, built the demo data and screenshot script, and pushed the repository |

### How they were used

- **Tests first.** AI drafted failing tests from the brief's business rules before any implementation existed. The red runs were executed and recorded before moving on.
- **Hard cases.** AI made it practical to cover concurrency cases that are tedious to write by hand: competing bookings for the last seats, double cancellation, and seat additions racing with bookings.
- **Verification.** Every AI change was checked by running commands, not by reading output: live PostgreSQL tests, migration round-trips, production builds, Playwright journeys, and screenshot inspection.
- **Refactoring safety.** For the Tailwind migration, a computed-style diff across 28 captured states was the acceptance check. A visual review alone was not.

### Reflection

AI changed where I spent my time. Boilerplate, the long tail of validation tests, and documentation went quickly. That left more of my attention for the decisions that needed judgement: how to lock seat inventory so two people can't buy the last ticket, keeping money out of floating point, and what the API should say when someone tries to cancel another user's booking.

It also taught me that AI output is a draft, not a result. It made confident mistakes. One was a script that sent a field the API's strict validation rejects, which running it caught straight away. Another was a CSS change that would have quietly altered line heights, which Claude Code caught in review and confirmed by measuring the page before and after. So every change was held to the same rule: run a check first, then accept the change only when the check passes. The red/green commits, the test suite against real PostgreSQL, and the before/after style comparison for the Tailwind migration all came from that habit.

Next time, I would export each AI chat session as soon as it ends, rather than gathering the history at the end of the project.

### Commit attribution

The brief asks for a `Co-authored-by` trailer on every AI-assisted commit. Three commits carry one (`Co-authored-by: OpenAI Codex`). The remaining commits were also AI-assisted but have no trailer; that was the repository owner's choice and is a deviation from the brief.

### Chat history

The [`prompts/`](prompts/) folder holds the AI chat history in the format each tool saved it. See [prompts/README.md](prompts/README.md) for the list of sessions.
