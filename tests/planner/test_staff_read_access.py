import jwt
from fastapi.testclient import TestClient
from services.planner_service.app.main import app


def test_staff_without_planner_permission_cannot_list_projects(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "access-test")
    client = TestClient(app)
    assert client.get("/projects").status_code == 401
    token = jwt.encode({"sub": "1", "username": "staff", "roles": ["admin", "calendar:read"]}, "access-test", algorithm="HS256")
    assert client.get("/projects", headers={"Authorization": "Bearer " + token}).status_code == 403
