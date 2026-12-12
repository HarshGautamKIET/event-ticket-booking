"""Booking endpoints: book tickets, list the caller's bookings, and cancel a booking."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.dependencies import CurrentUser, Database
from app.models import Booking
from app.schemas import BookingInput, BookingOutput
from app.services.bookings import book_tickets, cancel_booking

router = APIRouter(prefix="/api", tags=["Bookings"])


@router.post("/events/{event_id}/book", response_model=BookingOutput, status_code=201)
def book(event_id: UUID, data: BookingInput, db: Database, user: CurrentUser) -> Booking:
    """Book tickets for the signed-in user. See book_tickets for the 404/409 rules."""
    return book_tickets(db, event_id, user.id, data.tickets)


@router.get("/bookings/me", response_model=list[BookingOutput])
def my_bookings(
    db: Database,
    user: CurrentUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 24,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Booking]:
    """List the signed-in user's bookings, including cancelled ones, newest first."""
    # selectinload fetches all related events in one extra query instead of one per booking.
    return list(
        db.scalars(
            select(Booking)
            .where(Booking.user_id == user.id)
            .options(selectinload(Booking.event))
            .order_by(Booking.booked_at.desc(), Booking.id)
            .limit(limit)
            .offset(offset)
        )
    )


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOutput)
def cancel(booking_id: UUID, db: Database, user: CurrentUser) -> Booking:
    """Cancel one of the signed-in user's bookings. See cancel_booking for the 404/409 rules."""
    return cancel_booking(db, booking_id, user.id)
