"""Database models and domain constants for the Smart To-Do List app."""

from datetime import datetime
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

VALID_PRIORITIES = ("Low", "Medium", "High")
VALID_STATUSES = ("pending", "completed")
DEFAULT_CATEGORIES = ("Work", "Personal", "Study", "Health", "Finance", "Other")


def current_local_time() -> datetime:
    """Return the current local timestamp without microseconds."""
    return datetime.now().replace(microsecond=0)


class Task(db.Model):
    """Represents a single to-do task stored in the SQLite database."""

    __tablename__ = "tasks"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(120), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    category = db.Column(db.String(50), nullable=False, default="Personal")
    priority = db.Column(db.String(10), nullable=False, default="Medium")
    status = db.Column(db.String(15), nullable=False, default="pending")
    due_date = db.Column(db.DateTime, nullable=True)
    created_at = db.Column(db.DateTime, nullable=False, default=current_local_time)
    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        default=current_local_time,
        onupdate=current_local_time,
    )

    def is_overdue(self, reference_time: datetime | None = None) -> bool:
        """Return True when a pending task has passed its due date."""
        if self.status == "completed" or self.due_date is None:
            return False
        now = reference_time or current_local_time()
        return self.due_date < now

    def to_dict(self) -> dict:
        """Serialize the task model into a JSON-friendly dictionary."""
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "priority": self.priority,
            "status": self.status,
            "due_date": self.due_date.isoformat(timespec="minutes")
            if self.due_date
            else None,
            "is_overdue": self.is_overdue(),
            "created_at": self.created_at.isoformat(timespec="seconds")
            if self.created_at
            else None,
            "updated_at": self.updated_at.isoformat(timespec="seconds")
            if self.updated_at
            else None,
        }

    def __repr__(self) -> str:
        return f"<Task id={self.id} title={self.title!r} status={self.status!r}>"
