from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest


def test_admin_creates_an_event_with_normalized_unique_code(client, admin, event_data):
    response = client.post(
        "/api/events", json=event_data | {"event_code": " live-01 "}, headers=admin
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"]
    assert body["event_code"] == "LIVE-01"
    assert body["ticket_price"] == "1250.50"
    assert body["seats_available"] == 10


def test_create_duplicate_code_has_a_clear_error(client, admin, event, event_data):
    response = client.post(
        "/api/events", json=event_data | {"event_code": "live-01"}, headers=admin
    )
    assert response.status_code == 409
    assert "event code" in response.json()["detail"].lower()


def test_upcoming_list_excludes_past_events(client, admin, guest, event, event_data):
    past = event_data | {
        "event_code": "PAST",
        "starts_at": (datetime.now(UTC) - timedelta(days=1)).isoformat(),
    }
    assert client.post("/api/events", json=past, headers=admin).status_code == 201
    response = client.get("/api/events", headers=guest)
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [event["id"]]


@pytest.mark.parametrize(
    "params, expected",
    [
        ({"name": "EVENING"}, 1),
        ({"name": "no match"}, 0),
        ({"venue": "riverfront"}, 1),
        ({"venue": "stadium"}, 0),
        ({"category": "concert"}, 1),
        ({"category": "sports"}, 0),
        ({"min_price": "1250.50", "max_price": "1250.50"}, 1),
        ({"max_price": "1250.49"}, 0),
        ({"min_price": "1250.51"}, 0),
        ({"name": "Evening", "category": "sports"}, 0),
        ({"name": "%"}, 0),
    ],
)
def test_search_filters_combine_and_treat_wildcards_literally(
    client, guest, event, params, expected
):
    response = client.get("/api/events/search", headers=guest, params=params)
    assert response.status_code == 200
    assert len(response.json()) == expected


def test_search_date_boundaries_are_inclusive(client, guest, event):
    response = client.get(
        "/api/events/search",
        headers=guest,
        params={"date_from": event["starts_at"], "date_to": event["starts_at"]},
    )
    assert [item["id"] for item in response.json()] == [event["id"]]


@pytest.mark.parametrize(
    "params",
    [
        {"min_price": "20", "max_price": "10"},
        {"min_price": "-1"},
        {"date_from": "2030-02-02T00:00:00Z", "date_to": "2030-01-01T00:00:00Z"},
        {"date_from": "2030-01-01"},
        {"limit": 0},
        {"limit": 101},
        {"offset": -1},
    ],
)
def test_invalid_filters_are_rejected(client, guest, params):
    assert client.get("/api/events/search", headers=guest, params=params).status_code == 422


def test_admin_updates_event_and_rejects_duplicate_code(client, admin, event, event_data):
    second = client.post(
        "/api/events", json=event_data | {"event_code": "OTHER"}, headers=admin
    ).json()
    updated = event_data | {"name": "New concert name", "ticket_price": "99.95"}
    response = client.put(f"/api/events/{event['id']}", json=updated, headers=admin)
    assert response.status_code == 200
    assert response.json()["name"] == "New concert name"
    response = client.put(
        f"/api/events/{second['id']}", json=updated | {"event_code": "live-01"}, headers=admin
    )
    assert response.status_code == 409


def test_admin_can_add_seats_and_delete_an_unbooked_event(client, admin, event):
    response = client.post(
        f"/api/events/{event['id']}/add-seats", json={"seats": 50}, headers=admin
    )
    assert response.status_code == 200
    assert response.json()["seats_available"] == 60
    assert client.delete(f"/api/events/{event['id']}", headers=admin).status_code == 204
    assert client.get("/api/events", headers=admin).json() == []


@pytest.mark.parametrize("value", [0, -1, 1.5, True, "2", None])
def test_seat_increments_must_be_positive_integers(client, admin, event, value):
    assert (
        client.post(
            f"/api/events/{event['id']}/add-seats", json={"seats": value}, headers=admin
        ).status_code
        == 422
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"ticket_price": "-1"},
        {"ticket_price": "1.001"},
        {"ticket_price": "NaN"},
        {"seats_available": -1},
        {"seats_available": 1.1},
        {"starts_at": "2030-01-01T12:00:00"},
        {"event_code": " "},
        {"name": " "},
        {"category": "unknown"},
    ],
)
def test_invalid_event_fields_are_rejected(client, admin, event_data, changes):
    assert client.post("/api/events", json=event_data | changes, headers=admin).status_code == 422


def test_event_permissions_are_enforced(client, guest, event, event_data):
    path = f"/api/events/{event['id']}"
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/events/search").status_code == 401
    assert client.post("/api/events", json=event_data, headers=guest).status_code == 403
    assert client.put(path, json=event_data, headers=guest).status_code == 403
    assert client.delete(path, headers=guest).status_code == 403
    assert client.post(f"{path}/add-seats", json={"seats": 1}, headers=guest).status_code == 403


def test_missing_event_returns_404(client, admin, event_data):
    path = f"/api/events/{uuid4()}"
    assert client.put(path, json=event_data, headers=admin).status_code == 404
    assert client.delete(path, headers=admin).status_code == 404
    assert client.post(f"{path}/add-seats", json={"seats": 1}, headers=admin).status_code == 404


def test_event_pagination(client, admin, guest, event, event_data):
    client.post("/api/events", headers=admin, json=event_data | {"event_code": "SECOND"})
    first = client.get("/api/events", headers=guest, params={"limit": 1}).json()
    second = client.get("/api/events", headers=guest, params={"limit": 1, "offset": 1}).json()
    assert len(first) == len(second) == 1
    assert first[0]["id"] != second[0]["id"]
