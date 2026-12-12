# Test-first development record

Each red run was executed before implementing its feature. Red commits deliberately contain failing tests.

| Slice | Red result | Green result |
| --- | --- | --- |
| Registration and authentication | 13 failed: endpoints absent | 13 passed |
| Event administration and search | 17 failed, 24 fixture errors, 1 passed: event creation absent | 55 passed across authentication and events |
| Booking and cancellation | 21 failed, 1 passed: booking endpoints and storage absent | 77 passed; 97.51% backend coverage |
| Attendee interface | 6 failed against the placeholder component | 6 passed; production build passed |
