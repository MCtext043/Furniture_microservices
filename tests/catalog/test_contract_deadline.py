"""Contract deadline preview must count workdays and expose occupied dates."""

import pytest


def test_deadline_counts_thirty_workdays_from_signature(catalog_client):
    response = catalog_client.get("/crm/calendar/deadline", params={"signature_date": "2026-10-01", "workdays": 30})
    assert response.status_code == 200, response.text
    assert response.json() == {"deadline": "2026-11-13", "orders": []}


@pytest.mark.parametrize("start, expected", [("2026-10-09", "2026-10-12"), ("2026-12-30", "2027-01-11"), ("2026-03-06", "2026-03-10")])
def test_deadline_skips_weekends_and_holidays(catalog_client, start, expected):
    response = catalog_client.get("/crm/calendar/deadline", params={"signature_date": start, "workdays": 1})
    assert response.status_code == 200
    assert response.json()["deadline"] == expected


def test_increasing_term_shows_free_day_without_changing_orders(catalog_client):
    ids = []
    for title, day, status in [("Монтаж кухни", "2026-11-13", "технолог"), ("Монтаж шкафа", "2026-11-13", "доставлено"), ("Другой день", "2026-11-16", "технолог"), ("Отказ", "2026-11-13", "отказались дорого")]:
        response = catalog_client.post("/crm/orders", json={"title": title, "delivery_date": day, "status": status, "install_address": "Ленина, 10"})
        assert response.status_code == 201, response.text
        ids.append(response.json()["id"])
    occupied = catalog_client.get("/crm/calendar/deadline", params={"signature_date": "2026-10-01", "workdays": 30})
    assert occupied.status_code == 200, occupied.text
    assert {row["id"] for row in occupied.json()["orders"]} == set(ids[:2])
    assert occupied.json()["orders"][0]["install_address"] == "Ленина, 10"
    free = catalog_client.get("/crm/calendar/deadline", params={"signature_date": "2026-10-01", "workdays": 32})
    assert free.status_code == 200
    assert free.json() == {"deadline": "2026-11-17", "orders": []}
    unchanged = {order["id"]: order["delivery_date"] for order in catalog_client.get("/crm/orders").json()}
    assert unchanged == dict(zip(ids, ["2026-11-13", "2026-11-13", "2026-11-16", "2026-11-13"]))


@pytest.mark.parametrize("days", ["0", "-1", "1.5", "367", "abc"])
def test_invalid_workdays_rejected(catalog_client, days):
    assert catalog_client.get("/crm/calendar/deadline", params={"signature_date": "2026-10-01", "workdays": days}).status_code == 422


def test_invalid_signature_date_rejected(catalog_client):
    assert catalog_client.get("/crm/calendar/deadline", params={"signature_date": "2026-02-30", "workdays": 30}).status_code == 422


def test_date_overflow_rejected(catalog_client):
    assert catalog_client.get("/crm/calendar/deadline", params={"signature_date": "9999-12-31", "workdays": 30}).status_code == 422
