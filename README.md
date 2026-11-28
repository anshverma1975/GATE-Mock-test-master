# GATE Mock Test

A Flask-based online quiz platform for creating GATE mock tests, managing subjects and questions, and tracking student performance.

**Live demo:** https://gate-mock-test-master.onrender.com/

## Features

### Student
- Register and log in
- Browse subjects and quizzes
- Attempt multiple-choice quizzes
- View scores and detailed answer reviews
- Track quiz history and performance
- Update account passwords

### Admin
- Manage subjects, quizzes, and questions
- Add, edit, and delete quiz content
- View student results and attempts
- Monitor users and recent activity
- Access a dedicated admin dashboard

## Tech Stack

- **Backend:** Python, Flask, Flask-SQLAlchemy
- **Database:** SQLite for local development, PostgreSQL-compatible `DATABASE_URL` for deployment
- **Frontend:** HTML, CSS, Jinja templates
- **Deployment:** Gunicorn on Render

## Project Structure

```text
GATE-Mock-test-master/
├── app.py                 # Application routes and app initialization
├── controller/
│   ├── config.py          # Environment and database configuration
│   ├── database.py        # SQLAlchemy database instance
│   └── models.py          # Database models
├── templates/             # Jinja HTML templates
├── static/css/base.css    # Shared styles
├── requirements.txt       # Python dependencies
└── render.yaml            # Render deployment configuration
```

## Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/anshverma1975/GATE-Mock-test-master.git
cd GATE-Mock-test-master
```

### 2. Create a virtual environment

```bash
python -m venv .venv
```

Activate it:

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

The application will be available at `http://127.0.0.1:5000`.

## Configuration

The app uses environment variables when available:

| Variable | Purpose | Default |
|---|---|---|
| `SECRET_KEY` | Flask session and security key | Built-in development key |
| `DATABASE_URL` | Database connection string | `sqlite:///quiz_master.db` |

For production, set `SECRET_KEY` to a strong random value and provide a persistent database URL.

```bash
export SECRET_KEY="your-secure-secret-key"
export DATABASE_URL="postgresql://username:password@host/database"
```

## Default Admin Account

The application creates an admin account automatically when the database is initialized if no admin already exists.

- **Username:** `admin`
- **Password:** `anshverma1975`

> **Security:** Change the default credentials before deploying or use a production database and secure configuration.

## Database

On startup, the app creates all database tables defined in `controller/models.py`. The local database is stored in the Flask SQLite instance directory.

Main models include:

- `User`
- `Subject`
- `Quiz`
- `Question`
- `Attempt`
- `AttemptAnswer`
- `Activity`

## Deployment

The included `render.yaml` defines the Render web service:

```yaml
buildCommand: pip install -r requirements.txt
startCommand: gunicorn app:app
```

When deploying:

1. Create a Python web service in Render.
2. Connect this GitHub repository.
3. Set `SECRET_KEY` and `DATABASE_URL` as environment variables.
4. Deploy using the start command above.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Commit your changes.
4. Open a pull request.

## License

No license has been added to this repository. All rights remain with the repository owner unless a license is explicitly provided.