import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.database import Base, build_engine, get_db
from app.main import app


@pytest.fixture
def client(monkeypatch):
    """A client on an empty database. Set TEST_DATABASE_URL to run the suite on PostgreSQL."""
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    url = os.environ.get("TEST_DATABASE_URL")
    engine = build_engine(url) if url else build_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)

    def override():
        with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app, headers={"X-Workspace-Id": "test-workspace-00000001"}, raise_server_exceptions=False)
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def demo(client):
    assert client.post("/api/demo/reset").status_code == 200
    return client


@pytest.fixture
def ac(client):
    response = client.post("/api/appliances", json={
        "name": "AC", "category": "ac", "wattage": 1500, "hours_per_day": 8, "days_per_month": 30})
    assert response.status_code == 201
    return response.json()
