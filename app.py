"""Flask application entry point and REST API for the Smart To-Do List app."""

from datetime import datetime
import os
from flask import Flask, jsonify, render_template, request
from sqlalchemy import case
from sqlalchemy.exc import SQLAlchemyError

from config import Config, INSTANCE_DIR
from models import (
    DEFAULT_CATEGORIES,
    Task,
    VALID_PRIORITIES,
    VALID_STATUSES,
    current_local_time,
    db,
)


def parse_due_date(raw_value) -> tuple[datetime | None, str | None]:
    """Parse an ISO-8601 date/datetime string into a naive local datetime."""
    if raw_value is None or raw_value == "":
        return None, None
    if not isinstance(raw_value, str):
        return None, "Due date must be a valid date/time string."

    cleaned = raw_value.strip()
    if not cleaned:
        return None, None

    try:
        parsed = datetime.fromisoformat(cleaned)
    except ValueError:
        return None, "Invalid due date format. Use YYYY-MM-DDTHH:MM."

    if parsed.tzinfo is not None:
        parsed = parsed.replace(tzinfo=None)
    return parsed.replace(second=0, microsecond=0), None


def validate_task_payload(data: object, partial: bool = False) -> tuple[dict, dict]:
    """Validate and normalize incoming JSON payloads for task creation/update."""
    if not isinstance(data, dict):
        return {}, {"body": "Request body must be a JSON object."}

    errors: dict[str, str] = {}
    cleaned: dict = {}

    if not partial or "title" in data:
        raw_title = data.get("title")
        if not isinstance(raw_title, str) or not raw_title.strip():
            errors["title"] = "Task title is required."
        else:
            title = raw_title.strip()
            if len(title) > 120:
                errors["title"] = "Task title cannot exceed 120 characters."
            else:
                cleaned["title"] = title

    if not partial or "description" in data:
        raw_desc = data.get("description", "")
        if raw_desc is None:
            cleaned["description"] = ""
        elif not isinstance(raw_desc, str):
            errors["description"] = "Description must be text."
        elif len(raw_desc.strip()) > 2000:
            errors["description"] = "Description cannot exceed 2000 characters."
        else:
            cleaned["description"] = raw_desc.strip()

    if not partial or "category" in data:
        raw_category = data.get("category", "Personal")
        if raw_category is None or (isinstance(raw_category, str) and not raw_category.strip()):
            cleaned["category"] = "Personal"
        elif not isinstance(raw_category, str):
            errors["category"] = "Category must be text."
        else:
            category = raw_category.strip()
            if len(category) > 50:
                errors["category"] = "Category cannot exceed 50 characters."
            else:
                cleaned["category"] = category

    if not partial or "priority" in data:
        raw_priority = data.get("priority", "Medium")
        if not isinstance(raw_priority, str) or raw_priority not in VALID_PRIORITIES:
            errors["priority"] = (
                f"Priority must be one of: {', '.join(VALID_PRIORITIES)}."
            )
        else:
            cleaned["priority"] = raw_priority

    if "status" in data or not partial:
        raw_status = data.get("status", "pending")
        if not isinstance(raw_status, str) or raw_status not in VALID_STATUSES:
            errors["status"] = (
                f"Status must be one of: {', '.join(VALID_STATUSES)}."
            )
        else:
            cleaned["status"] = raw_status

    if "due_date" in data or not partial:
        parsed_due_date, date_error = parse_due_date(data.get("due_date"))
        if date_error:
            errors["due_date"] = date_error
        else:
            cleaned["due_date"] = parsed_due_date

    return cleaned, errors


def compute_dashboard_stats() -> dict:
    """Compute live summary metrics and category counts from SQLite."""
    now = current_local_time()
    all_tasks = Task.query.all()

    total = len(all_tasks)
    completed = sum(1 for task in all_tasks if task.status == "completed")
    pending = total - completed
    overdue = sum(1 for task in all_tasks if task.is_overdue(now))
    completion_percentage = round((completed / total) * 100) if total > 0 else 0

    category_counts = {cat: 0 for cat in DEFAULT_CATEGORIES}
    for task in all_tasks:
        category_counts[task.category] = category_counts.get(task.category, 0) + 1

    return {
        "total": total,
        "completed": completed,
        "pending": pending,
        "overdue": overdue,
        "completion_percentage": completion_percentage,
        "categories": category_counts,
    }


def apply_task_filters(query, args):
    """Apply search, status, priority, category, and sorting to a Task query."""
    now = current_local_time()

    search = (args.get("search") or "").strip()
    if search:
        query = query.filter(Task.title.ilike(f"%{search}%"))

    status_filter = (args.get("status") or "all").strip().lower()
    if status_filter == "pending":
        query = query.filter(Task.status == "pending")
    elif status_filter == "completed":
        query = query.filter(Task.status == "completed")
    elif status_filter == "overdue":
        query = query.filter(
            Task.status == "pending",
            Task.due_date.isnot(None),
            Task.due_date < now,
        )

    priority_filter = (args.get("priority") or "all").strip()
    if priority_filter != "all" and priority_filter in VALID_PRIORITIES:
        query = query.filter(Task.priority == priority_filter)

    category_filter = (args.get("category") or "all").strip()
    if category_filter and category_filter.lower() != "all":
        query = query.filter(Task.category == category_filter)

    sort_by = (args.get("sort_by") or "created_at").strip()
    order = (args.get("order") or "desc").strip().lower()
    is_asc = order == "asc"

    if sort_by == "due_date":
        # Push tasks without a due date to the bottom regardless of direction.
        null_rank = case((Task.due_date.is_(None), 1), else_=0)
        date_col = Task.due_date.asc() if is_asc else Task.due_date.desc()
        query = query.order_by(null_rank.asc(), date_col, Task.created_at.desc())
    elif sort_by == "priority":
        priority_rank = case(
            (Task.priority == "High", 3),
            (Task.priority == "Medium", 2),
            else_=1,
        )
        rank_col = priority_rank.asc() if is_asc else priority_rank.desc()
        query = query.order_by(rank_col, Task.created_at.desc())
    else:
        created_col = Task.created_at.asc() if is_asc else Task.created_at.desc()
        query = query.order_by(created_col, Task.id.desc())

    return query


def create_app(config_class=Config) -> Flask:
    """Create and configure the Flask application instance."""
    app = Flask(__name__, instance_path=INSTANCE_DIR)
    app.config.from_object(config_class)

    os.makedirs(app.instance_path, exist_ok=True)
    db.init_app(app)

    with app.app_context():
        db.create_all()

    @app.route("/")
    def index():
        """Render the main dashboard page."""
        return render_template("index.html", categories=DEFAULT_CATEGORIES)

    @app.route("/api/tasks", methods=["GET"])
    def get_tasks():
        """Return filtered/sorted tasks and live dashboard statistics."""
        query = apply_task_filters(Task.query, request.args)
        tasks = query.all()
        return jsonify(
            {
                "tasks": [task.to_dict() for task in tasks],
                "stats": compute_dashboard_stats(),
            }
        ), 200

    @app.route("/api/tasks/<int:task_id>", methods=["GET"])
    def get_task(task_id: int):
        """Return a single task by ID."""
        task = db.session.get(Task, task_id)
        if not task:
            return jsonify({"error": f"Task with ID {task_id} was not found."}), 404
        return jsonify({"task": task.to_dict()}), 200

    @app.route("/api/tasks", methods=["POST"])
    def create_task():
        """Validate input and persist a new task in SQLite."""
        payload = request.get_json(silent=True)
        cleaned, errors = validate_task_payload(payload, partial=False)
        if errors:
            return jsonify({"error": "Validation failed.", "details": errors}), 400

        now = current_local_time()
        task = Task(
            title=cleaned["title"],
            description=cleaned["description"],
            category=cleaned["category"],
            priority=cleaned["priority"],
            status=cleaned["status"],
            due_date=cleaned["due_date"],
            created_at=now,
            updated_at=now,
        )

        try:
            db.session.add(task)
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify({"error": "Failed to save task to the database."}), 500

        return jsonify(
            {
                "message": "Task created successfully.",
                "task": task.to_dict(),
                "stats": compute_dashboard_stats(),
            }
        ), 201

    @app.route("/api/tasks/<int:task_id>", methods=["PUT"])
    def update_task(task_id: int):
        """Update an existing task in SQLite."""
        task = db.session.get(Task, task_id)
        if not task:
            return jsonify({"error": f"Task with ID {task_id} was not found."}), 404

        payload = request.get_json(silent=True)
        cleaned, errors = validate_task_payload(payload, partial=True)
        if errors:
            return jsonify({"error": "Validation failed.", "details": errors}), 400

        if not cleaned:
            return jsonify({"error": "No valid fields provided for update."}), 400

        for field, value in cleaned.items():
            setattr(task, field, value)
        task.updated_at = current_local_time()

        try:
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify({"error": "Failed to update task in the database."}), 500

        return jsonify(
            {
                "message": "Task updated successfully.",
                "task": task.to_dict(),
                "stats": compute_dashboard_stats(),
            }
        ), 200

    @app.route("/api/tasks/<int:task_id>/toggle", methods=["PATCH"])
    def toggle_task_status(task_id: int):
        """Toggle a task status between pending and completed."""
        task = db.session.get(Task, task_id)
        if not task:
            return jsonify({"error": f"Task with ID {task_id} was not found."}), 404

        task.status = "completed" if task.status == "pending" else "pending"
        task.updated_at = current_local_time()

        try:
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify({"error": "Failed to update task status."}), 500

        label = "completed" if task.status == "completed" else "pending"
        return jsonify(
            {
                "message": f"Task marked as {label}.",
                "task": task.to_dict(),
                "stats": compute_dashboard_stats(),
            }
        ), 200

    @app.route("/api/tasks/<int:task_id>", methods=["DELETE"])
    def delete_task(task_id: int):
        """Delete a task permanently from SQLite."""
        task = db.session.get(Task, task_id)
        if not task:
            return jsonify({"error": f"Task with ID {task_id} was not found."}), 404

        try:
            db.session.delete(task)
            db.session.commit()
        except SQLAlchemyError:
            db.session.rollback()
            return jsonify({"error": "Failed to delete task from the database."}), 500

        return jsonify(
            {
                "message": "Task deleted successfully.",
                "stats": compute_dashboard_stats(),
            }
        ), 200

    @app.route("/api/stats", methods=["GET"])
    def get_stats():
        """Return live dashboard statistics."""
        return jsonify({"stats": compute_dashboard_stats()}), 200

    @app.errorhandler(404)
    def handle_not_found(error):
        if request.path.startswith("/api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        return render_template("index.html", categories=DEFAULT_CATEGORIES), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(error):
        return jsonify({"error": "HTTP method not allowed on this endpoint."}), 405

    @app.errorhandler(500)
    def handle_server_error(error):
        return jsonify({"error": "An unexpected internal server error occurred."}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True)
