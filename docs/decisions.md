# Requirements and decisions

The source assessment requests a FastAPI-compatible REST API, a persistent database, a React and Tailwind SPA, and test-first development. The chosen stack is Python, FastAPI, SQLAlchemy, PostgreSQL, React, TypeScript, Vite, and Tailwind.

## Required behavior

- Register and log in with token authentication.
- Protect every event and booking endpoint.
- Allow admins to create, update, delete events and add seats.
- List upcoming events and search by name, venue, category, date range, and price range.
- Reject duplicate event codes on creation and update.
- Accept only positive whole ticket counts within available inventory.
- Reject booking and cancellation once an event starts.
- Preserve each booking's user, event, ticket count, booking-time total, timestamp, and status.
- Permit only the booking owner to cancel, and restore seats exactly once.
- Provide registration, login, discovery, booking, cancellation, and admin interfaces.
- Supply setup documentation, screenshots, test results, and an AI usage statement.

## Defined edge cases

- Event codes are trimmed and normalized to uppercase. Email addresses are normalized to lowercase.
- Money uses PostgreSQL NUMERIC and Python Decimal; API money values are decimal strings. The demonstration UI uses INR.
- Event times must contain an explicit UTC offset. The database stores timezone-aware timestamps; the UI displays local time.
- Event list and search return upcoming events only, ordered by start time and ID. Pagination uses limit and offset.
- Deletion is rejected when an event has any booking history, including cancelled bookings. This preserves user records.
- Admin seat edits set current availability; adding seats is an atomic increment. Both serialize with booking and cancellation.
- An event with confirmed bookings cannot be moved into the past.
- Registration cannot choose a role. Admin provisioning is an explicit CLI operation.
- JWTs expire after one hour by default. The SPA stores its token in memory, so a page refresh requires login.
- Search boundaries are inclusive. Empty or reversed date and price intervals are rejected where applicable.
- Booking, cancellation, event editing, and seat addition use PostgreSQL transactions and a consistent event-first locking order.
- No payment processing, reserved seat map, password recovery, or email delivery is required by the assessment.

## Development process

Write failing endpoint tests, record the failure, commit the tests, implement the smallest coherent feature, and run the tests before committing the implementation. Concurrent inventory tests use separate PostgreSQL connections.

The user's direct instructions override the assessment on code comments and commit trailers: code has no comments; approximately 30% of commits include an AI co-author. The assessment asks for attribution on every AI-assisted commit, so this is an explicit submission deviation. The README will accurately describe AI involvement.
