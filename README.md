# TaskFlow — Smart To-Do List Web Application

A responsive, full-stack task management dashboard built with **Python Flask**, **Flask-SQLAlchemy**, **SQLite**, and vanilla **HTML5 / CSS3 / JavaScript**. Designed as a clean, portfolio-ready Junior Full-Stack Software Developer project demonstrating RESTful API design, ORM database persistence, server & client validation, and modern responsive UI/UX.

---

## Key Features

### Task Management (Full CRUD)
- **Create Tasks**: Modal form with title, description, category, priority, and due date/time.
- **View & Organize**: Clean task cards with priority border indicators, category pills, and due-date badges.
- **Edit Tasks**: Update any field including status, priority, category, and due date.
- **Toggle Status**: One-click completion toggle (`pending` ↔ `completed`) synced directly with SQLite.
- **Delete Confirmation**: Custom accessible confirmation modal before permanently deleting a task.

### Search, Filter & Sort
- **Search by Title**: Debounced live title search backed by SQLAlchemy `ILIKE` queries.
- **Multi-Facet Filtering**: Filter by status (`All`, `Pending`, `Completed`, `Overdue`), priority (`Low`, `Medium`, `High`), and category (`Work`, `Personal`, `Study`, `Health`, `Finance`, `Other`).
- **Sorting**: Sort by creation date (newest/oldest), due date (soonest/latest, keeping undated tasks at the bottom), or priority (High → Low).

### Analytics Dashboard & UX
- **Live Summary Cards**: Total tasks, Completed, Pending, Overdue, and Completion Percentage with an animated progress bar.
- **Sidebar Navigation**: Quick status views and per-category task counters, collapsing into a mobile drawer on smaller screens.
- **Dark & Light Mode**: Persistent theme preference stored in `localStorage`.
- **Validation & Notifications**: Both client-side and server-side validation with inline field error messages and toast notifications.

---

## Technology Stack

- **Frontend**: HTML5, CSS3 (CSS Grid, Flexbox, Custom Properties), Vanilla JavaScript (ES6+ Fetch API)
- **Backend**: Python 3, Flask
- **Database & ORM**: SQLite + Flask-SQLAlchemy (SQLAlchemy 2.0)
- **Testing**: `pytest`
- **Version Control**: Git & GitHub

---

## Project Structure

```text
todo-app/
├── app.py                  # Flask application factory, REST API routes, validation & error handlers
├── config.py               # App and test configuration classes
├── models.py               # SQLAlchemy Task model and domain constants
├── requirements.txt        # Pinned Python dependencies
├── .gitignore              # Git ignore rules for venv, cache, and local DB
├── README.md               # Project documentation
├── templates/
│   └── index.html          # Semantic HTML5 dashboard template
├── static/
│   ├── css/
│   │   └── style.css       # Responsive design system with Light & Dark mode variables
│   └── js/
│       └── script.js       # Frontend state management, API client, and DOM rendering
├── instance/
│   └── tasks.db            # SQLite database (auto-created on first run)
└── tests/
    └── test_app.py         # Automated Flask + SQLAlchemy integration tests
```

---

## Database Schema (`tasks` Table)

| Column | Type | Constraints / Default | Description |
| :--- | :--- | :--- | :--- |
| `id` | `Integer` | Primary Key | Unique task identifier |
| `title` | `String(120)` | `NOT NULL` | Task title |
| `description` | `Text` | `NOT NULL`, `""` | Detailed notes |
| `category` | `String(50)` | `NOT NULL`, `"Personal"` | Task category |
| `priority` | `String(10)` | `NOT NULL`, `"Medium"` | `Low`, `Medium`, or `High` |
| `status` | `String(15)` | `NOT NULL`, `"pending"` | `pending` or `completed` |
| `due_date` | `DateTime` | `NULL` allowed | Optional due date & time |
| `created_at` | `DateTime` | `NOT NULL` | Creation timestamp |
| `updated_at` | `DateTime` | `NOT NULL` | Last modification timestamp |

---

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Serves the main dashboard UI |
| `GET` | `/api/tasks` | Lists tasks with optional `search`, `status`, `priority`, `category`, `sort_by`, `order` query params + live `stats` |
| `GET` | `/api/tasks/<id>` | Retrieves a single task by ID |
| `POST` | `/api/tasks` | Validates and creates a new task in SQLite |
| `PUT` | `/api/tasks/<id>` | Validates and updates an existing task |
| `PATCH` | `/api/tasks/<id>/toggle` | Toggles status between `pending` and `completed` |
| `DELETE` | `/api/tasks/<id>` | Permanently deletes a task |
| `GET` | `/api/stats` | Returns live dashboard metrics |

---

## Installation & Setup Instructions

### 1. Clone the Repository
```bash
git clone https://github.com/<your-username>/smart-todo-app.git
cd smart-todo-app
```

### 2. Create and Activate a Virtual Environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the Application
```bash
python app.py
```
Open your browser and visit `http://127.0.0.1:5000`.  
The SQLite database (`instance/tasks.db`) is created automatically on startup.

### 5. Run Automated Tests
```bash
pytest -v
```

---

## Git & GitHub Upload Instructions

```bash
# 1. Initialize Git inside the todo-app folder
git init

# 2. Check files to be committed (.venv and local .db are ignored by .gitignore)
git status

# 3. Stage and commit your code
git add .
git commit -m "feat: build TaskFlow Smart To-Do List app with Flask, SQLite, and responsive UI"

# 4. Create a new empty repository on GitHub (e.g., smart-todo-app), then link and push:
git branch -M main
git remote add origin https://github.com/<your-username>/smart-todo-app.git
git push -u origin main
```

---

## Screenshots

Save screenshots of your running application in the `screenshots/` directory (for example `dashboard-light.png`, `dashboard-dark.png`, and `mobile-view.png`) and reference them here in Markdown:

```markdown
![Dashboard Light Mode](screenshots/dashboard-light.png)
![Dashboard Dark Mode](screenshots/dashboard-dark.png)
```
