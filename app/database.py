"""SQLAlchemy engine and per-request session wiring."""

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import get_settings


class Base(DeclarativeBase):
    """Declarative base shared by all ORM models."""

    pass


@lru_cache
def get_engine() -> Engine:
    """Return the process-wide engine, created lazily so importing the app needs no database."""
    # pool_pre_ping discards pooled connections the server has closed before handing them out.
    return create_engine(get_settings().database_url, pool_pre_ping=True)


def get_session() -> Generator[Session]:
    """FastAPI dependency yielding one session per request, closed when the request ends."""
    with Session(get_engine()) as session:
        yield session
