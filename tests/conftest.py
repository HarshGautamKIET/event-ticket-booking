import os
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

os.environ.setdefault("JWT_SECRET", "test-secret-that-is-long-enough-for-hmac-sha256")
os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://tickets:tickets@localhost:55433/tickets_test"
)

from app.database import Base, get_session
from app.main import create_app


@pytest.fixture(scope="session")
def engine():
    url = os.environ.get("TEST_DATABASE_URL", os.environ["DATABASE_URL"])
    if not make_url(url).database.endswith("_test"):
        raise RuntimeError("Tests require a separate database whose name ends in _test")
    schema = f"test_{uuid4().hex}"
    root = create_engine(url)
    with root.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    Base.metadata.create_all(engine)
    yield engine
    engine.dispose()
    with root.begin() as connection:
        connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
    root.dispose()


@pytest.fixture(autouse=True)
def clean_database(engine):
    tables = ", ".join(f'"{table.name}"' for table in Base.metadata.sorted_tables)
    if tables:
        with engine.begin() as connection:
            connection.execute(text(f"TRUNCATE {tables} CASCADE"))


@pytest.fixture
def db(engine):
    with Session(engine) as session:
        yield session


@pytest.fixture
def application(engine):
    app = create_app()

    def session_override():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = session_override
    return app


@pytest.fixture
def client(application):
    with TestClient(application) as client:
        yield client


@pytest.fixture
def account(client, db):
    def create(email="guest@example.com", admin=False):
        password = "a-long-test-password"
        response = client.post(
            "/api/auth/register", json={"name": "Test Guest", "email": email, "password": password}
        )
        assert response.status_code == 201, response.text
        if admin:
            db.execute(
                text("UPDATE users SET is_admin = true WHERE email = :email"), {"email": email}
            )
            db.commit()
        token = client.post("/api/auth/login", json={"email": email, "password": password}).json()[
            "access_token"
        ]
        return {"Authorization": f"Bearer {token}"}

    return create


@pytest.fixture
def admin(account):
    return account("admin@example.com", admin=True)


@pytest.fixture
def guest(account):
    return account()


@pytest.fixture
def event_data():
    return {
        "event_code": "LIVE-01",
        "name": "Evening Concert",
        "venue": "Riverfront Hall",
        "category": "concert",
        "starts_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        "ticket_price": "1250.50",
        "seats_available": 10,
    }


@pytest.fixture
def event(client, admin, event_data):
    response = client.post("/api/events", json=event_data, headers=admin)
    assert response.status_code == 201, response.text
    return response.json()
