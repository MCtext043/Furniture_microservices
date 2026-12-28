import jwt
from fastapi.testclient import TestClient
from services.cutting_service.app.main import app


def test_cutting_history_needs_cutting_permission(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "access-test")
    client = TestClient(app)
    assert client.get("/jobs").status_code == 401
    token = jwt.encode({"sub": "1", "username": "staff", "roles": ["admin", "calendar:read"]}, "access-test", algorithm="HS256")
    assert client.get("/jobs", headers={"Authorization": "Bearer " + token}).status_code == 403
