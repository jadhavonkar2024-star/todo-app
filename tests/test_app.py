"""Automated API and database integration tests for Smart To-Do List."""

from datetime import datetime, timedelta
import pytest

from app import create_app
from config import TestConfig
from models import db


@pytest.fixture()
def client():
    """Create a fresh Flask test client and in-memory database per test."""
    app = create_app(TestConfig)
    with app.test_client() as test_client:
        yield test_client
    with app.app_context():
        db.session.remove()
        db.drop_all()


def test_empty_tasks_and_stats(client):
    response = client.get("/api/tasks")
    assert response.status_code == 200
    data = response.get_json()
    assert data["tasks"] == []
    assert data["stats"]["total"] == 0
    assert data["stats"]["completion_percentage"] == 0


def test_create_and_fetch_task(client):
    due = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
    res = client.post(
        "/api/tasks",
        json={
            "title": "Build Flask API",
            "description": "Implement CRUD endpoints with validation",
            "category": "Work",
            "priority": "High",
            "due_date": due,
        },
    )
    assert res.status_code == 201
    payload = res.get_json()
    task = payload["task"]
    assert task["title"] == "Build Flask API"
    assert task["priority"] == "High"
    assert task["status"] == "pending"
    assert task["is_overdue"] is False
    assert payload["stats"]["total"] == 1
    assert payload["stats"]["pending"] == 1


def test_validation_rejects_blank_title_and_invalid_priority(client):
    res = client.post(
        "/api/tasks",
        json={"title": "   ", "priority": "Urgent", "due_date": "not-a-date"},
    )
    assert res.status_code == 400
    details = res.get_json()["details"]
    assert "title" in details
    assert "priority" in details
    assert "due_date" in details


def test_update_toggle_and_delete_task(client):
    create_res = client.post(
        "/api/tasks",
        json={"title": "Initial Title", "priority": "Low", "category": "Study"},
    )
    task_id = create_res.get_json()["task"]["id"]

    update_res = client.put(
        f"/api/tasks/{task_id}",
        json={"title": "Updated Title", "priority": "Medium"},
    )
    assert update_res.status_code == 200
    assert update_res.get_json()["task"]["title"] == "Updated Title"
    assert update_res.get_json()["task"]["priority"] == "Medium"

    toggle_res = client.patch(f"/api/tasks/{task_id}/toggle")
    assert toggle_res.status_code == 200
    toggle_data = toggle_res.get_json()
    assert toggle_data["task"]["status"] == "completed"
    assert toggle_data["stats"]["completed"] == 1
    assert toggle_data["stats"]["completion_percentage"] == 100

    delete_res = client.delete(f"/api/tasks/{task_id}")
    assert delete_res.status_code == 200
    assert delete_res.get_json()["stats"]["total"] == 0

    missing_res = client.get(f"/api/tasks/{task_id}")
    assert missing_res.status_code == 404


def test_overdue_search_filter_and_sort(client):
    past = (datetime.now() - timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M")
    future = (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%dT%H:%M")

    client.post(
        "/api/tasks",
        json={
            "title": "Submit tax report",
            "category": "Finance",
            "priority": "High",
            "due_date": past,
        },
    )
    client.post(
        "/api/tasks",
        json={
            "title": "Read clean code",
            "category": "Study",
            "priority": "Low",
            "due_date": future,
        },
    )

    overdue_res = client.get("/api/tasks?status=overdue")
    assert overdue_res.status_code == 200
    overdue_data = overdue_res.get_json()
    assert len(overdue_data["tasks"]) == 1
    assert overdue_data["tasks"][0]["title"] == "Submit tax report"
    assert overdue_data["stats"]["overdue"] == 1

    search_res = client.get("/api/tasks?search=clean")
    assert len(search_res.get_json()["tasks"]) == 1
    assert search_res.get_json()["tasks"][0]["category"] == "Study"

    sort_res = client.get("/api/tasks?sort_by=due_date&order=asc")
    titles = [t["title"] for t in sort_res.get_json()["tasks"]]
    assert titles == ["Submit tax report", "Read clean code"]


def test_homepage_renders_dashboard(client):
    res = client.get("/")
    assert res.status_code == 200
    html = res.get_data(as_text=True)
    assert "TaskFlow" in html
    assert "Completion Rate" in html

