from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Event
from app.schemas import EventFilters


def locked_event(db: Session, event_id: UUID) -> Event:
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
    db.add(event)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        if getattr(error.orig, "sqlstate", None) != "23505":
            raise
        raise HTTPException(status_code=409, detail="This event code is already in use") from None
    db.refresh(event)
    return event


def find_events(db: Session, filters: EventFilters) -> list[Event]:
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
