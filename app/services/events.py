"""Event persistence helpers: row locking, saving with duplicate-code handling, and search."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Event
from app.schemas import EventFilters


def locked_event(db: Session, event_id: UUID) -> Event:
    """Load an event and hold a row lock on it until the transaction ends.

    Every operation that changes seat inventory goes through this lock, so concurrent
    bookings, cancellations and admin edits on the same event are serialized.
    Raises 404 if the event does not exist.
    """
    # SELECT ... FOR UPDATE blocks other writers on this row; populate_existing makes the
    # session overwrite any stale copy it already holds with the values read under the lock.
    event = db.scalar(
        select(Event)
        .where(Event.id == event_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


def save_event(db: Session, event: Event) -> Event:
    """Commit a new or changed event and return it refreshed from the database.

    Raises 409 when the event code is already used by another event.
    """
    db.add(event)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        # 23505 is PostgreSQL's unique_violation; the only unique column on events is
        # event_code. Other integrity errors are unexpected and propagate unchanged.
        if getattr(error.orig, "sqlstate", None) != "23505":
            raise
        raise HTTPException(status_code=409, detail="This event code is already in use") from None
    db.refresh(event)
    return event


def find_events(db: Session, filters: EventFilters) -> list[Event]:
    """Return upcoming events matching every supplied filter, soonest first.

    Events that have already started are never listed. Name and venue match as
    case-insensitive substrings; date and price bounds are inclusive.
    """
    query = select(Event).where(Event.starts_at > datetime.now(UTC))
    if filters.name:
        query = query.where(Event.name.icontains(filters.name, autoescape=True))
    if filters.venue:
        query = query.where(Event.venue.icontains(filters.venue, autoescape=True))
    if filters.category:
        query = query.where(Event.category == filters.category)
    if filters.date_from is not None:
        query = query.where(Event.starts_at >= filters.date_from)
    if filters.date_to is not None:
        query = query.where(Event.starts_at <= filters.date_to)
    if filters.min_price is not None:
        query = query.where(Event.ticket_price >= filters.min_price)
    if filters.max_price is not None:
        query = query.where(Event.ticket_price <= filters.max_price)
    return list(
        db.scalars(
            query.order_by(Event.starts_at, Event.id).limit(filters.limit).offset(filters.offset)
        )
    )
