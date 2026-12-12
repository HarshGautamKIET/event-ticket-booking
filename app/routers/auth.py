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
    user = User(name=data.name, email=data.email, password_hash=password_hasher.hash(data.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This email is already registered") from None
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenOutput)
def login(data: LoginInput, db: Database) -> TokenOutput:
    user = db.scalar(select(User).where(User.email == data.email))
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
    return user
