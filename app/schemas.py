"""Request and response schemas; request validation rules for the API live here."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

# Emails are trimmed and lower-cased before validation so the unique constraint and login
# lookups treat differently-cased spellings as the same account.
Email = Annotated[
    EmailStr,
    BeforeValidator(lambda value: value.strip().lower() if isinstance(value, str) else value),
]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class InputModel(BaseModel):
    """Base for request bodies: unknown fields are rejected rather than silently ignored."""

    model_config = ConfigDict(extra="forbid")


class RegisterInput(InputModel):
    name: Name
    email: Email
    password: str = Field(min_length=10, max_length=128)


class LoginInput(InputModel):
    email: Email
    password: str = Field(min_length=1, max_length=128)


class UserOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    email: str
    is_admin: bool


class TokenOutput(BaseModel):
    access_token: str
    token_type: str = "bearer"


Category = Literal["concert", "conference", "sports", "theatre"]
# Money matches the Numeric(12, 2) ticket_price column. strict=True on counts rejects
# floats and numeric strings such as 2.5 or "3".
Money = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2, allow_inf_nan=False)]
PositiveCount = Annotated[int, Field(strict=True, ge=1, le=1_000_000)]


class EventInput(InputModel):
    """Full event details for create and update; event codes are stored upper-cased."""

    event_code: Annotated[
        str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=1, max_length=40)
    ]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    venue: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    category: Category
    starts_at: AwareDatetime
    ticket_price: Money
    seats_available: int = Field(strict=True, ge=0, le=1_000_000)


class EventOutput(EventInput):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    seats_available: int


class AddSeatsInput(InputModel):
    seats: PositiveCount


class EventFilters(InputModel):
    """Optional query-string filters and pagination for event listing and search."""

    name: str | None = Field(default=None, min_length=1, max_length=160)
    venue: str | None = Field(default=None, min_length=1, max_length=200)
    category: Category | None = None
    date_from: AwareDatetime | None = None
    date_to: AwareDatetime | None = None
    min_price: Money | None = None
    max_price: Money | None = None
    limit: int = Field(default=24, ge=1, le=100)
    offset: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_ranges(self) -> Self:
        """Reject inverted date or price ranges with a 422 instead of returning no results."""
        if (
            self.date_from is not None
            and self.date_to is not None
            and self.date_from > self.date_to
        ):
            raise ValueError("date_from must be before or equal to date_to")
        if (
            self.min_price is not None
            and self.max_price is not None
            and self.min_price > self.max_price
        ):
            raise ValueError("min_price must be less than or equal to max_price")
        return self


class BookingInput(InputModel):
    tickets: PositiveCount


class BookingOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    event_id: UUID
    tickets: int
    total_price: Decimal
    booked_at: datetime
    status: Literal["confirmed", "cancelled"]
    event: EventOutput
