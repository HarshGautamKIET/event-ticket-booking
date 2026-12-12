from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError


def book(client, event, guest, tickets=2):
    return client.post(f"/api/events/{event['id']}/book", json={"tickets": tickets}, headers=guest)


def seats(client, event, guest):
    return client.get(f"/api/events/{event['id']}", headers=guest).json()["seats_available"]


def move_event_to_past(db, event):
    db.execute(
        text("UPDATE events SET starts_at = :starts_at WHERE id = :id"),
        {"id": event["id"], "starts_at": datetime.now(UTC) - timedelta(seconds=1)},
    )
    db.commit()


def test_booking_persists_a_price_snapshot_and_reduces_seats(
    client, guest, event, admin, event_data, db
):
    response = book(client, event, guest, 3)
    assert response.status_code == 201
    booking = response.json()
    assert booking["tickets"] == 3
    assert booking["total_price"] == "3751.50"
    assert booking["status"] == "confirmed"
    assert booking["event_id"] == event["id"]
    assert booking["booked_at"]
    assert seats(client, event, guest) == 7
    row = db.execute(text("SELECT tickets, total_price, user_id FROM bookings")).one()
    assert row.tickets == 3
    assert row.total_price == Decimal("3751.50")
    assert str(row.user_id) == booking["user_id"]
    updated = event_data | {"ticket_price": "2000.00", "seats_available": 7}
    assert client.put(f"/api/events/{event['id']}", json=updated, headers=admin).status_code == 200
    assert client.get("/api/bookings/me", headers=guest).json()[0]["total_price"] == "3751.50"


@pytest.mark.parametrize("tickets", [0, -1, 1.5, True, "2", None, 1_000_001])
def test_invalid_ticket_count_never_changes_inventory(client, guest, event, tickets):
    assert book(client, event, guest, tickets).status_code == 422
    assert seats(client, event, guest) == 10
    assert client.get("/api/bookings/me", headers=guest).json() == []


def test_missing_ticket_count_is_rejected(client, guest, event):
    assert client.post(f"/api/events/{event['id']}/book", json={}, headers=guest).status_code == 422
    assert seats(client, event, guest) == 10


def test_insufficient_seats_and_sold_out_event_do_not_create_bookings(client, guest, event):
    response = book(client, event, guest, 11)
    assert response.status_code == 409
    assert "seats" in response.json()["detail"].lower()
    assert seats(client, event, guest) == 10
    assert book(client, event, guest, 10).status_code == 201
    assert book(client, event, guest, 1).status_code == 409
    assert seats(client, event, guest) == 0
    assert len(client.get("/api/bookings/me", headers=guest).json()) == 1


def test_started_event_cannot_be_booked(client, guest, event, db):
    move_event_to_past(db, event)
    assert book(client, event, guest).status_code == 409
    assert seats(client, event, guest) == 10


def test_only_owner_sees_and_cancels_booking(client, guest, event, account):
    booking = book(client, event, guest).json()
    stranger = account("stranger@example.com")
    assert client.get("/api/bookings/me", headers=stranger).json() == []
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=stranger).status_code == 404
    assert seats(client, event, guest) == 8
    assert len(client.get("/api/bookings/me", headers=guest).json()) == 1


def test_cancellation_restores_inventory_exactly_once(client, guest, event):
    booking = book(client, event, guest).json()
    path = f"/api/bookings/{booking['id']}/cancel"
    response = client.post(path, headers=guest)
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert response.json()["total_price"] == "2501.00"
    assert seats(client, event, guest) == 10
    assert client.post(path, headers=guest).status_code == 409
    assert seats(client, event, guest) == 10


def test_cannot_cancel_after_the_event_starts(client, guest, event, db):
    booking = book(client, event, guest).json()
    move_event_to_past(db, event)
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=guest).status_code == 409
    assert seats(client, event, guest) == 8


def test_event_with_booking_history_cannot_be_deleted(client, guest, event, admin):
    booking = book(client, event, guest).json()
    assert client.delete(f"/api/events/{event['id']}", headers=admin).status_code == 409
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=guest).status_code == 200
    assert client.delete(f"/api/events/{event['id']}", headers=admin).status_code == 409


def test_event_with_confirmed_bookings_cannot_be_moved_into_the_past(
    client, guest, event, admin, event_data
):
    assert book(client, event, guest).status_code == 201
    changes = event_data | {"starts_at": (datetime.now(UTC) - timedelta(days=1)).isoformat()}
    assert client.put(f"/api/events/{event['id']}", json=changes, headers=admin).status_code == 409


def test_booking_and_cancellation_require_authentication(client, event):
    assert book(client, event, {}, 1).status_code == 401
    assert client.get("/api/bookings/me").status_code == 401
    assert client.post(f"/api/bookings/{uuid4()}/cancel").status_code == 401


def test_missing_booking_and_event_return_404(client, guest):
    assert client.post(f"/api/bookings/{uuid4()}/cancel", headers=guest).status_code == 404
    assert (
        client.post(f"/api/events/{uuid4()}/book", json={"tickets": 1}, headers=guest).status_code
        == 404
    )


def test_concurrent_bookings_cannot_oversell(application, client, guest, event, db):
    barrier = Barrier(2)

    def reserve():
        with TestClient(application) as worker:
            barrier.wait(timeout=5)
            return book(worker, event, guest, 7).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: reserve(), range(2)))
    assert sorted(results) == [201, 409]
    assert seats(client, event, guest) == 3
    assert db.execute(text("SELECT sum(tickets) FROM bookings")).scalar_one() == 7


def test_concurrent_cancellations_restore_tickets_once(application, client, guest, event):
    booking = book(client, event, guest, 4).json()
    barrier = Barrier(2)

    def cancel():
        with TestClient(application) as worker:
            barrier.wait(timeout=5)
            return worker.post(f"/api/bookings/{booking['id']}/cancel", headers=guest).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: cancel(), range(2)))
    assert sorted(results) == [200, 409]
    assert seats(client, event, guest) == 10


def test_seat_addition_and_booking_do_not_lose_updates(application, client, admin, guest, event):
    barrier = Barrier(2)

    def operate(add):
        with TestClient(application) as worker:
            barrier.wait(timeout=5)
            if add:
                return worker.post(
                    f"/api/events/{event['id']}/add-seats", json={"seats": 5}, headers=admin
                ).status_code
            return book(worker, event, guest, 3).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        assert sorted(executor.map(operate, [True, False])) == [200, 201]
    assert seats(client, event, guest) == 12


def test_failed_booking_insert_rolls_back_the_seat_change(client, guest, event, db):
    db.execute(text("ALTER TABLE bookings ADD CONSTRAINT reject_two CHECK (tickets <> 2)"))
    db.commit()
    try:
        with pytest.raises(IntegrityError):
            book(client, event, guest, 2)
        assert seats(client, event, guest) == 10
        assert client.get("/api/bookings/me", headers=guest).json() == []
    finally:
        db.execute(text("ALTER TABLE bookings DROP CONSTRAINT reject_two"))
        db.commit()
