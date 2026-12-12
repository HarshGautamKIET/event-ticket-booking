"""Event endpoints: browsing and search for signed-in users, catalogue management for admins."""

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import select

from app.dependencies import AdminUser, CurrentUser, Database
from app.models import Booking, Event
from app.schemas import AddSeatsInput, EventFilters, EventInput, EventOutput
from app.services.events import find_events, locked_event, save_event

router = APIRouter(prefix="/api/events", tags=["Events"])


@router.post("", response_model=EventOutput, status_code=201)
def create_event(data: EventInput, db: Database, user: AdminUser) -> Event:
    """Create an event (admin only). Returns 409 if the event code is already in use."""
    return save_event(db, Event(**data.model_dump()))


# Listing and searching are the same operation: /search exists as a readable alias and
# both routes accept the same optional filters.
@router.get("", response_model=list[EventOutput])
@router.get("/search", response_model=list[EventOutput])
def list_events(
    filters: Annotated[EventFilters, Query()], db: Database, user: CurrentUser
) -> list[Event]:
    """List upcoming events, optionally filtered by name, venue, category, date and price."""
    return find_events(db, filters)


@router.get("/{event_id}", response_model=EventOutput)
def get_event(event_id: UUID, db: Database, user: CurrentUser) -> Event:
    """Return a single event by id, or 404 if it does not exist."""
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


@router.put("/{event_id}", response_model=EventOutput)
def update_event(event_id: UUID, data: EventInput, db: Database, user: AdminUser) -> Event:
    """Replace an event's details (admin only).

    Raises 404 if the event does not exist, and 409 if the new start time is in the past
    while confirmed bookings exist, or if the new event code is already in use.
    """
    # Lock the row so seat counts cannot change under a concurrent booking while we overwrite.
    event = locked_event(db, event_id)
    if data.starts_at <= datetime.now(UTC) and db.scalar(
        select(Booking.id)
        .where(Booking.event_id == event_id, Booking.status == "confirmed")
        .limit(1)
    ):
        raise HTTPException(
            status_code=409, detail="An event with confirmed bookings cannot move into the past"
        )
    for name, value in data.model_dump().items():
        setattr(event, name, value)
    return save_event(db, event)


@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: UUID, db: Database, user: AdminUser) -> Response:
    """Delete an event (admin only). Returns 404 if missing, 409 if it has any bookings."""
    event = locked_event(db, event_id)
    # Cancelled bookings count too: attendees' booking history must keep pointing at the event.
    if db.scalar(select(Booking.id).where(Booking.event_id == event_id).limit(1)):
        raise HTTPException(status_code=409, detail="Events with booking history cannot be deleted")
    db.delete(event)
    db.commit()
    return Response(status_code=204)


@router.post("/{event_id}/add-seats", response_model=EventOutput)
def add_seats(event_id: UUID, data: AddSeatsInput, db: Database, user: AdminUser) -> Event:
    """Increase an event's seat inventory (admin only).

    Raises 404 if the event does not exist, and 409 if the total would exceed the limit.
    """
    event = locked_event(db, event_id)
    # seats_available is a PostgreSQL INTEGER column; reject totals above its maximum value.
    if event.seats_available + data.seats > 2_147_483_647:
        raise HTTPException(
            status_code=409, detail="Seat inventory would exceed the supported limit"
        )
    event.seats_available += data.seats
    return save_event(db, event)
