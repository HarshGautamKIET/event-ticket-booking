from uuid import uuid4

from sqlalchemy import text

from app.security import create_token


def test_token_for_a_deleted_or_missing_user_is_rejected(client):
    token = create_token(uuid4())
    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    )


def test_health_endpoint(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_unknown_event_details_return_404(client, guest):
    assert client.get(f"/api/events/{uuid4()}", headers=guest).status_code == 404


def test_seat_addition_cannot_overflow_database_integer(client, admin, event, db):
    db.execute(
        text("UPDATE events SET seats_available = 2147483647 WHERE id = :id"), {"id": event["id"]}
    )
    db.commit()
    response = client.post(f"/api/events/{event['id']}/add-seats", headers=admin, json={"seats": 1})
    assert response.status_code == 409
    assert (
        client.get(f"/api/events/{event['id']}", headers=admin).json()["seats_available"]
        == 2147483647
    )


def test_booking_list_pagination_keeps_user_isolation(client, guest, event, account):
    for _ in range(3):
        assert (
            client.post(
                f"/api/events/{event['id']}/book", headers=guest, json={"tickets": 1}
            ).status_code
            == 201
        )
    first = client.get("/api/bookings/me?limit=2", headers=guest).json()
    second = client.get("/api/bookings/me?limit=2&offset=2", headers=guest).json()
    assert len(first) == 2
    assert len(second) == 1
    assert second[0]["id"] not in {booking["id"] for booking in first}
    stranger = account("different@example.com")
    assert client.get("/api/bookings/me?limit=2", headers=stranger).json() == []
