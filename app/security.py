"""Password hashing and signed JWT access tokens."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

password_hasher = PasswordHash.recommended()
# Verified against when a login email is unknown, so failed logins take the same time
# whether or not the account exists.
dummy_hash = password_hasher.hash("unused-password-for-missing-accounts")
TOKEN_ISSUER = "event-ticket-booking"


def create_token(user_id: UUID) -> str:
    """Issue an HS256 access token for the user that expires after the configured minutes."""
    settings = get_settings()
    now = datetime.now(UTC)
    return jwt.encode(
        {
            "sub": str(user_id),
            "iat": now,
            "exp": now + timedelta(minutes=settings.access_token_minutes),
            "iss": TOKEN_ISSUER,
            "aud": TOKEN_ISSUER,
        },
        settings.jwt_secret,
        algorithm="HS256",
    )


def decode_token(token: str) -> UUID:
    """Verify a token's signature, expiry, issuer and audience and return its user id.

    Raises jwt.InvalidTokenError or ValueError for tokens that fail any check.
    """
    # Pinning the algorithm list prevents a token from choosing a weaker algorithm.
    payload = jwt.decode(
        token,
        get_settings().jwt_secret,
        algorithms=["HS256"],
        issuer=TOKEN_ISSUER,
        audience=TOKEN_ISSUER,
        options={"require": ["sub", "exp", "iss", "aud"]},
    )
    return UUID(payload["sub"])
