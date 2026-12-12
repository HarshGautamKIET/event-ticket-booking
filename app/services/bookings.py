"""Booking and cancellation rules, applied under an event row lock to keep inventory exact."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Booking
from app.services.events import locked_event


def book_tickets(db: Session, event_id: UUID, user_id: UUID, tickets: int) -> Booking:
    """Reserve tickets for a user and deduct them from the event's seat inventory.

    Raises 404 if the event does not exist, and 409 if it has already started or
    has fewer seats left than requested.
    """
    # Locking the event first means concurrent bookings check and decrement seats one at a
    # time, so the event can never be oversold.
    event = locked_event(db, event_id)
    if event.starts_at <= datetime.now(UTC):
        raise HTTPException(status_code=409, detail="This event has already started")
    if tickets > event.seats_available:
        raise HTTPException(status_code=409, detail="Not enough seats available")
    event.seats_available -= tickets
    booking = Booking(
        user_id=user_id,
        event_id=event.id,
        tickets=tickets,
        # Snapshot the price paid so later ticket price changes do not alter past bookings.
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def cancel_booking(db: Session, booking_id: UUID, user_id: UUID) -> Booking:
    """Cancel one of the user's bookings and return its tickets to the event.

    Raises 404 if the booking does not exist or belongs to another user, and 409 if it
    is already cancelled, the event has started, or restoring seats would overflow.
    """
    # Scoping the lookup to the caller makes other users' bookings indistinguishable from
    # missing ones (404 rather than 403), so booking ids cannot be probed.
    event_id = db.scalar(
        select(Booking.event_id).where(Booking.id == booking_id, Booking.user_id == user_id)
    )
    if event_id is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    # Lock the event before the booking: book_tickets also locks the event first, and a
    # consistent lock order prevents deadlocks between concurrent bookings and cancellations.
    event = locked_event(db, event_id)
    booking = db.scalar(select(Booking).where(Booking.id == booking_id).with_for_update())
    if booking.status == "cancelled":
        raise HTTPException(status_code=409, detail="This booking has already been cancelled")
    if event.starts_at <= datetime.now(UTC):
        raise HTTPException(
            status_code=409, detail="Bookings cannot be cancelled after the event starts"
        )
    # seats_available is a PostgreSQL INTEGER column; reject totals above its maximum value.
    if event.seats_available + booking.tickets > 2_147_483_647:
        raise HTTPException(
            status_code=409, detail="Seat inventory would exceed the supported limit"
        )
    booking.status = "cancelled"
    event.seats_available += booking.tickets
    db.commit()
    db.refresh(booking)
    return booking
