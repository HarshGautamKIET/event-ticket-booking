from datetime import UTC, datetime, timedelta

import jwt
import pytest
from sqlalchemy import text

from app.config import get_settings

USER = {"name": "Asha", "email": "asha@example.com", "password": "correct-horse-staple"}


def test_registration_stores_a_password_hash_and_no_public_role(client, db):
    response = client.post("/api/auth/register", json=USER)
    assert response.status_code == 201
    body = response.json()
    assert body["email"] == USER["email"]
    assert body["is_admin"] is False
    assert "password" not in body
    assert "password_hash" not in body
    stored = db.execute(text("SELECT password_hash FROM users")).scalar_one()
    assert stored != USER["password"]
    assert stored.startswith("$argon2id$")


def test_duplicate_email_is_case_insensitive(client):
    assert client.post("/api/auth/register", json=USER).status_code == 201
    response = client.post("/api/auth/register", json=USER | {"email": "ASHA@EXAMPLE.COM"})
    assert response.status_code == 409
    assert "email" in response.json()["detail"].lower()


@pytest.mark.parametrize(
    "changes",
    [{"email": "broken"}, {"password": "short"}, {"name": "  "}, {"is_admin": True}],
)
def test_invalid_registration_is_rejected(client, changes):
    assert client.post("/api/auth/register", json=USER | changes).status_code == 422


def test_login_returns_a_token_and_current_user(client):
    client.post("/api/auth/register", json=USER)
    response = client.post("/api/auth/login", json=USER | {"name": None})
    assert response.status_code == 422
    response = client.post(
        "/api/auth/login", json={"email": "ASHA@example.com", "password": USER["password"]}
    )
    assert response.status_code == 200
    assert response.json()["token_type"] == "bearer"
    token = response.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["name"] == "Asha"


@pytest.mark.parametrize("email", ["asha@example.com", "unknown@example.com"])
def test_login_rejects_incorrect_credentials_with_the_same_error(client, email):
    client.post("/api/auth/register", json=USER)
    response = client.post("/api/auth/login", json={"email": email, "password": "wrong"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Incorrect email or password"


@pytest.mark.parametrize("token", [None, "broken", "a.b.c"])
def test_current_user_rejects_missing_or_invalid_tokens(client, token):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_expired_token_is_rejected(client):
    user = client.post("/api/auth/register", json=USER).json()
    token = jwt.encode(
        {
            "sub": user["id"],
            "exp": datetime.now(UTC) - timedelta(seconds=1),
            "iss": "event-ticket-booking",
            "aud": "event-ticket-booking",
        },
        get_settings().jwt_secret,
        algorithm="HS256",
    )
    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    )
