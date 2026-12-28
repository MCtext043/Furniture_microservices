import jwt
import pytest

SECRET = "staff-access-tests"


def headers(roles, username="employee"):
    return {"Authorization": "Bearer " + jwt.encode({"sub": "1", "username": username, "roles": roles}, SECRET, algorithm="HS256")}


@pytest.mark.parametrize("path", ["/crm/orders", "/crm/warehouse", "/crm/calendar", "/crm/field-dictionaries", "/crm/orders/dashboard", "/crm/calendar/deadline?signature_date=2026-10-01&workdays=30"])
def test_private_reads_require_login_and_section(catalog_client, monkeypatch, path):
    monkeypatch.setenv("JWT_SECRET_KEY", SECRET)
    assert catalog_client.get(path).status_code == 401
    assert catalog_client.get(path, headers=headers(["admin"])).status_code == 403
    assert catalog_client.get(path, headers=headers(["user"])).status_code == 403


def test_calendar_employee_cannot_read_crm_or_prices(catalog_client, monkeypatch):
    created = catalog_client.post("/crm/orders", json={"title": "Private quote", "price_admin": 90000, "price_assembler": 15000, "notes": "internal"}).json()
    monkeypatch.setenv("JWT_SECRET_KEY", SECRET)
    employee = headers(["admin", "calendar:read"])
    assert catalog_client.get("/crm/orders", headers=employee).status_code == 403
    assert catalog_client.get("/crm/warehouse", headers=employee).status_code == 403
    calendar = catalog_client.get("/crm/calendar", headers=employee)
    assert calendar.status_code == 200
    row = next(item for item in calendar.json() if item["id"] == created["id"])
    assert row["price_admin"] is None
    assert row["price_assembler"] is None
    assert row["notes"] == ""
    assembler = catalog_client.get("/crm/calendar", headers=headers(["admin", "calendar:read", "crm:assembler_price:read"]))
    assert assembler.json()[0]["price_assembler"] == 15000


def test_customer_cannot_read_another_customers_orders(catalog_client, monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", SECRET)
    assert catalog_client.get("/crm/orders/user/another", headers=headers(["user"])).status_code == 403


def test_crm_staff_can_read_orders_but_not_manage_staff(catalog_client, monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", SECRET)
    assert catalog_client.get("/crm/orders", headers=headers(["admin", "crm:orders:write"])).status_code == 200


@pytest.mark.parametrize("roles", [["admin", "calendar:read"], ["admin", "assets:write"], ["admin", "crm:orders:status"], ["admin", "catalog:write"]])
def test_reading_calendar_or_files_does_not_grant_order_mutations(catalog_client, monkeypatch, roles):
    monkeypatch.setenv("JWT_SECRET_KEY", SECRET)
    employee = headers(roles)
    assert catalog_client.post("/crm/orders", json={"title": "Forbidden creation"}, headers=employee).status_code == 403
    assert catalog_client.patch("/crm/orders/999999", json={"price_admin": 1}, headers=employee).status_code == 403
    assert catalog_client.delete("/crm/orders/999999", headers=employee).status_code == 403
