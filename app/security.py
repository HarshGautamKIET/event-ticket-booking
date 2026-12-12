from datetime import UTC, datetime, timedelta
from uuid import UUID

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

password_hasher = PasswordHash.recommended()
dummy_hash = password_hasher.hash("unused-password-for-missing-accounts")
TOKEN_ISSUER = "event-ticket-booking"


def create_token(user_id: UUID) -> str:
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
    payload = jwt.decode(
        token,
        get_settings().jwt_secret,
        algorithms=["HS256"],
        issuer=TOKEN_ISSUER,
        audience=TOKEN_ISSUER,
        options={"require": ["sub", "exp", "iss", "aud"]},
    )
    return UUID(payload["sub"])
