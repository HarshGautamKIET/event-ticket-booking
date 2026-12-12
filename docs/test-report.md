# Test report

Verified on 13 December 2026 using real PostgreSQL 17, Python 3.13, and Chrome. Docker also compiled the frontend with Node 22 and ran the API under Linux.

| Check | Result |
| --- | --- |
| Backend API, authorization, and business rules | 83 passed |
| Backend coverage | 98.62% statements; minimum required is 90% |
| React behavior tests | 6 passed |
| Live browser journeys | 3 passed, none skipped |
| PostgreSQL migration upgrade, drift check, downgrade, re-upgrade | Passed |
| Python lint and formatting | Passed |
| TypeScript and Vite production build | Passed |
| Docker Compose build and health checks | Passed |
| Event-page horizontal overflow at 1440, 1024, 768, 390, and 320 pixels | None observed |
| Tailwind refactor: computed styles and geometry of 14 UI states at 1440 and 390 pixels, before vs after | No element position or size changed |

After the documentation and Tailwind refactor commits, the backend suite (83 passed), lint and format checks, React tests (6 passed), production build, and the 3 browser journeys (run in Chrome against the Vite dev server) were re-run and passed.

## Important cases exercised

- Registration validates input, rejects duplicate emails, stores Argon2 hashes, and cannot assign an admin role.
- JWT verification rejects missing, malformed, expired, and unknown-user tokens.
- Admin permissions protect event creation, updates, deletion, and seat addition.
- Event codes remain unique on both creation and update, including case variations.
- Search combines literal name/venue matching with category, date, and price filters. Boundaries and reversed intervals are checked.
- Invalid ticket counts, insufficient inventory, sold-out events, and past events leave inventory unchanged.
- Bookings persist the owner, event, count, original total price, timestamp, and status.
- Later ticket-price updates do not alter recorded totals.
- Only the booking owner can cancel before the event starts. Repeated cancellation restores no extra seats.
- Competing bookings for the last seats result in one successful booking and one conflict.
- Concurrent cancellations restore seats once. Seat additions and bookings do not lose updates.
- A forced database insertion failure rolls back the inventory decrement.
- Events with booking history cannot be deleted. Confirmed bookings prevent moving an event into the past.
- Browser journeys cover registration, search, booking two tickets, cancellation, logout, and admin creation/editing/seat addition/deletion.

The backend statement report excludes the operator CLI. Its seed and create-admin commands were verified manually against the development database. The default database dependency is exercised by the live Docker/browser checks; API unit/integration tests override it with isolated PostgreSQL sessions.

## Evidence and limits

[JUnit XML](test-results.xml), [coverage XML](coverage.xml), [screenshots](screenshots/), and [red/green results](tdd.md) are included. Browser traces and its HTML report are generated locally under `frontend/` and ignored by Git.

One upstream Starlette warning reports that its `httpx` test-client adapter is deprecated. It does not fail tests. Alembic's legacy path-separator warning was corrected by specifying `path_separator = os`.

The design skill's marketing-page gate is separate from application tests. It identified a muted-label contrast issue, which was corrected. Its remaining expectations for full-screen promotional sections, decorative scenes, and a marketing hero do not fit the side-by-side authentication form. These findings are documented in [interface notes](design.md); that gate is not claimed as passing.

This is not a load test or an external security audit. GitHub Actions ran the backend, frontend, and browser jobs on the published repository, and all three passed (run 49024389823).
