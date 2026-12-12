"""Authentication endpoints: account registration, password login and current-user lookup."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.dependencies import CurrentUser, Database
from app.models import User
from app.schemas import LoginInput, RegisterInput, TokenOutput, UserOutput
from app.security import create_token, dummy_hash, password_hasher

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=UserOutput, status_code=201)
def register(data: RegisterInput, db: Database) -> User:
    """Create an attendee account. Returns 409 if the email is already registered."""
    user = User(name=data.name, email=data.email, password_hash=password_hasher.hash(data.password))
    db.add(user)
    # Rely on the unique email constraint rather than a pre-check, which two concurrent
    # registrations could both pass.
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This email is already registered") from None
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenOutput)
def login(data: LoginInput, db: Database) -> TokenOutput:
    """Exchange email and password for a bearer token. Returns 401 on any mismatch."""
    user = db.scalar(select(User).where(User.email == data.email))
    # Always run a password verification, against a dummy hash for unknown emails, so the
    # response time does not reveal whether an account exists.
    valid = password_hasher.verify(data.password, user.password_hash if user else dummy_hash)
    if user is None or not valid:
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return TokenOutput(access_token=create_token(user.id))


@router.get("/me", response_model=UserOutput)
def me(user: CurrentUser) -> User:
    """Return the profile of the user identified by the bearer token."""
    return user
