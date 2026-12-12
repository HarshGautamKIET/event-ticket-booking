"""FastAPI dependencies for the database session and bearer-token authentication."""

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_session
from app.models import User
from app.security import decode_token

Database = Annotated[Session, Depends(get_session)]
# auto_error=False passes a missing header through as None so current_user can answer it
# with the same 401 response it uses for bad tokens.
bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


def current_user(db: Database, credentials: Credentials) -> User:
    """Resolve the bearer token to a user.

    Raises 401 when the token is missing, invalid, expired, or names a user that no longer
    exists.
    """
    unauthorized = HTTPException(
        status_code=401, detail="Invalid or expired token", headers={"WWW-Authenticate": "Bearer"}
    )
    if credentials is None:
        raise unauthorized
    try:
        user_id = decode_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError, TypeError):
        raise unauthorized from None
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def admin_user(user: CurrentUser) -> User:
    """Require an authenticated administrator; raises 403 for other signed-in users."""
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


AdminUser = Annotated[User, Depends(admin_user)]
