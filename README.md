# Quiz Master — Flask REST API + Vue SPA

A full-stack quiz platform for creating GATE mock tests, managing subjects and
questions, attempting quizzes, and tracking student performance. The backend is a
token-protected Flask REST API; the frontend is a Vue 3 single page application that
talks to it with Axios.

## Project overview

Quiz Master has two kinds of users:

- **Students** register, browse subjects and quizzes, attempt multiple-choice quizzes,
  review their answers and track their score history.
- **Admins** manage subjects, quizzes and questions, and monitor every student attempt.

## Features

### Authentication
- Registration and login with hashed passwords (Flask-Security password hashing)
- Signed, expiring access tokens (1 day) sent as `Authorization: Bearer <token>`
- Role based access control (`admin` / `student`) enforced on every endpoint
- Change-password flow for logged-in users

### Student
- Dashboard with totals, average score, best/weak subject and recent activity
- Browse subjects, filter quizzes, attempt quizzes
- Server-side scoring, answer review and attempt history
- Profile page with performance summary

### Admin
- Dashboard with platform counts and recent activity
- Full CRUD for subjects, quizzes and questions
- Results table with quiz filter and username search

### Frontend
- Vue 3 + Vue Router (hash mode) + Axios, served by Flask
- Components kept as plain JS modules, Vue and Axios vendored locally in `static/vendor`
- Same visual design as the original Flask/Jinja application
- No build step required; no route/page reloads

## Tech stack

| Layer | Technology |
|---|---|
| API | Python, Flask, Flask-SQLAlchemy, Flask-Security |
| Auth | Flask-Security password hashing + itsdangerous signed access tokens |
| Database | SQLite (dev) / `DATABASE_URL` PostgreSQL (deploy) |
| Frontend | Vue 3, Vue Router, Axios |
| Deployment | Gunicorn on Render |

## Project structure

```text
GATE-Mock-test-master/
├── app.py                     # App setup, schema upgrade, SPA entry, legacy redirects
├── controller/
│   ├── api.py                 # REST API blueprint (auth, CRUD, attempts, admin)
│   ├── config.py              # Environment, Flask-Security and token configuration
│   ├── database.py            # SQLAlchemy instance
│   └── models.py              # User, Role, Subject, Quiz, Question, Attempt, Activity
├── templates/
│   ├── index.html             # Vue application shell
│   └── legacy/                # Retired server-rendered Jinja pages (kept for reference)
├── static/
│   ├── css/base.css           # Shared styles (kept from the original app)
│   ├── css/app.css            # SPA additions (auth screens, forms, layout)
│   ├── js/api.js              # Axios client, token storage, shared helpers
│   ├── js/views-auth.js       # Landing, login, register, profile views
│   ├── js/views-student.js    # Student dashboard, subjects, quizzes, attempts, results
│   ├── js/views-admin.js      # Admin dashboard, subjects, quizzes, questions, results
│   ├── js/app.js              # Router, navigation shell, app bootstrap
│   └── vendor/                # Vue, Vue Router and Axios (vendored, served locally)
├── requirements.txt
└── render.yaml
```

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/anshverma1975/GATE-Mock-test-master.git
cd GATE-Mock-test-master
```

### 2. Create and activate a virtual environment

```bash
python -m venv .venv
```

- **Windows:** `.venv\Scripts\activate`
- **macOS/Linux:** `source .venv/bin/activate`

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Run the application

```bash
python app.py
```

Open <http://127.0.0.1:5000>.

The Vue application is served from the same Flask process; there is no separate
frontend dev server and no npm build step.

### Default admin account

The app creates an admin account on first start if none exists:

- **Username:** `admin`
- **Password:** `anshverma1975`

> Change these credentials before deploying.

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `SECRET_KEY` | Flask session key and access-token signing key | Development key |
| `DATABASE_URL` | Database connection string | `sqlite:///quiz_master.db` |
| `SECURITY_PASSWORD_SALT` | Salt used by Flask-Security password hashing | Development salt |
| `TOKEN_MAX_AGE` | Access-token lifetime in seconds | `86400` (1 day) |

## API documentation

Base URL: `/api`. All endpoints return JSON. Protected endpoints require:

```http
Authorization: Bearer <access-token>
```

### Authentication

| Method | Endpoint | Auth | Body | Description |
|---|---|---|---|---|
| POST | `/auth/register` | — | `{ username, password, confirm_password }` | Create a student account |
| POST | `/auth/login` | — | `{ username, password }` | Returns `{ token, user }` |
| GET | `/auth/me` | student/admin | — | Current user + attempt stats |
| POST | `/auth/change-password` | student/admin | `{ current_password, new_password, confirm_password }` | Update password |

### Student

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/dashboard` | student | Counts, average score, best/weak subject, recent activity |
| GET | `/subjects` | student/admin | List subjects with quiz counts |
| GET | `/subjects/:id` | student/admin | Single subject |
| GET | `/subjects/:id/quizzes` | student/admin | Quizzes of one subject |
| GET | `/quizzes` | student/admin | All quizzes |
| GET | `/quizzes/:id` | student/admin | Quiz with questions (answers hidden) |
| POST | `/quizzes/:id/attempt` | student | `{ answers: { "<question_id>": 1-4 } }` → scored attempt |
| GET | `/attempts` | student | Own attempt history |
| GET | `/attempts/:id` | owner/admin | Attempt detail with answer review |

### Admin

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/summary` | Platform counts and recent activity |
| POST | `/subjects` | Create subject `{ name, description }` |
| PUT | `/subjects/:id` | Update subject |
| DELETE | `/subjects/:id` | Delete subject (and its quizzes, questions, attempts) |
| POST | `/quizzes` | Create quiz `{ title, subject_id }` |
| PUT | `/quizzes/:id` | Update quiz |
| DELETE | `/quizzes/:id` | Delete quiz (and its questions/attempts) |
| GET | `/admin/quizzes/:id` | Quiz with correct answers |
| POST | `/quizzes/:id/questions` | Add question |
| PUT | `/questions/:id` | Update question |
| DELETE | `/questions/:id` | Delete question |
| GET | `/admin/attempts?quiz_id=` | All attempts, optional quiz filter |

Question payload:

```json
{
  "question_text": "Which data structure uses FIFO?",
  "option1": "Stack",
  "option2": "Queue",
  "option3": "Tree",
  "option4": "Graph",
  "correct_option": 2,
  "marks": 1
}
```

Passwords follow the same rules on registration and password change: at least
4 characters, and the confirmation must match.

### Example request

```bash
curl -X POST http://127.0.0.1:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"anshverma1975"}'

curl http://127.0.0.1:5000/api/quizzes \
  -H "Authorization: Bearer <token>"
```

## Database notes

- Tables are created automatically on startup.
- Existing databases are upgraded in place on SQLite and PostgreSQL: the
  Flask-Security columns (`active`, `fs_uniquifier`, `email`) are added to the
  existing `users` table with a dialect-appropriate default and backfilled, and
  existing users keep their accounts.
- Passwords created by the previous version are stored in plain text. They are still
  accepted once and re-hashed automatically on the next successful login.
- Deleting a subject or quiz also removes its dependent questions, attempts and answers.

## Deployment

`render.yaml` runs the app with Gunicorn:

```yaml
buildCommand: pip install -r requirements.txt
startCommand: gunicorn app:app
```

On Render, set `SECRET_KEY`, `SECURITY_PASSWORD_SALT` and `DATABASE_URL` as environment
variables before deploying.
