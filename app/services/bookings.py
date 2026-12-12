from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Booking
from app.services.events import locked_event


def book_tickets(db: Session, event_id: UUID, user_id: UUID, tickets: int) -> Booking:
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
        total_price=event.ticket_price * tickets,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def cancel_booking(db: Session, booking_id: UUID, user_id: UUID) -> Booking:
    event_id = db.scalar(
        select(Booking.event_id).where(Booking.id == booking_id, Booking.user_id == user_id)
    )
    if event_id is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    event = locked_event(db, event_id)
    booking = db.scalar(select(Booking).where(Booking.id == booking_id).with_for_update())
    if booking.status == "cancelled":
        raise HTTPException(status_code=409, detail="This booking has already been cancelled")
    if event.starts_at <= datetime.now(UTC):
        raise HTTPException(
            status_code=409, detail="Bookings cannot be cancelled after the event starts"
        )
    if event.seats_available + booking.tickets > 2_147_483_647:
        raise HTTPException(
            status_code=409, detail="Seat inventory would exceed the supported limit"
        )
    booking.status = "cancelled"
    event.seats_available += booking.tickets
    db.commit()
    db.refresh(booking)
    return booking
