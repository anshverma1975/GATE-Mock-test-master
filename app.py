import uuid

from flask import Flask, jsonify, redirect, render_template, request
from flask_security import Security, SQLAlchemyUserDatastore
from sqlalchemy import inspect, or_, text

from controller.api import api
from controller.config import Config
from controller.database import db
from controller.models import Role, User

app = Flask(__name__, template_folder="templates", static_folder="static")
app.config.from_object(Config)
db.init_app(app)

user_datastore = SQLAlchemyUserDatastore(db, User, Role)
# The Vue frontend talks to the JSON API, so the HTML views are not registered.
security = Security(app, user_datastore, register_blueprint=False)

app.register_blueprint(api)


def user_column_migrations(dialect_name):
    """Return the ALTER TABLE statements an existing users table needs.

    PostgreSQL rejects a boolean column whose default is the integer ``1``,
    so the default has to be written per dialect.
    """
    if dialect_name == "postgresql":
        active_statement = (
            "ALTER TABLE users ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE"
        )
    else:
        active_statement = (
            "ALTER TABLE users ADD COLUMN active BOOLEAN NOT NULL DEFAULT 1"
        )

    return {
        "active": active_statement,
        "fs_uniquifier": "ALTER TABLE users ADD COLUMN fs_uniquifier VARCHAR(64)",
        "email": "ALTER TABLE users ADD COLUMN email VARCHAR(255)",
    }


def ensure_user_columns():
    """Add the columns introduced by Flask-Security to an existing database."""
    inspector = inspect(db.engine)
    if "users" not in inspector.get_table_names():
        return

    columns = {column["name"] for column in inspector.get_columns("users")}
    statements = user_column_migrations(db.engine.dialect.name)

    with db.engine.begin() as connection:
        for column, statement in statements.items():
            if column not in columns:
                connection.execute(text(statement))

    users = User.query.filter(
        or_(
            User.fs_uniquifier.is_(None),
            User.email.is_(None),
            User.active.is_(None),
        )
    ).all()

    for user in users:
        user.fs_uniquifier = user.fs_uniquifier or uuid.uuid4().hex
        user.email = user.email or f"{user.username}@quizmaster.local"
        if user.active is None:
            user.active = True

    if users:
        db.session.commit()


def seed_roles_and_admin():
    """Make sure the role rows and the default admin account exist."""
    admin_role = Role.query.filter_by(name="admin").first()
    if not admin_role:
        admin_role = Role(name="admin", description="Administrator")

    student_role = Role.query.filter_by(name="student").first()
    if not student_role:
        student_role = Role(name="student", description="Student")

    db.session.add_all([admin_role, student_role])
    db.session.commit()

    admin = User.query.filter_by(role="admin").first()
    if not admin:
        admin = user_datastore.create_user(
            username="admin",
            password="anshverma1975",
            role="admin",
            active=True,
            roles=[admin_role],
        )
        db.session.commit()
    elif admin_role not in admin.roles:
        admin.roles.append(admin_role)
        db.session.commit()


with app.app_context():
    db.create_all()
    ensure_user_columns()
    seed_roles_and_admin()


LEGACY_ROUTES = {
    "/home": "/#/home",
    "/dashboard": "/#/home",
    "/login": "/#/login",
    "/register": "/#/register",
    "/admin": "/#/admin",
    "/admin/subjects": "/#/admin/subjects",
    "/admin/quizzes": "/#/admin/quizzes",
    "/admin/results": "/#/admin/results",
    "/profile": "/#/profile",
    "/dashboard/subjects": "/#/subjects",
    "/dashboard/quizzes": "/#/quizzes",
    "/student/results": "/#/results",
}


@app.route("/")
def index():
    """Serve the Vue single page application."""
    return render_template("index.html")


@app.route("/home")
@app.route("/dashboard")
@app.route("/login")
@app.route("/register")
@app.route("/admin")
@app.route("/admin/subjects")
@app.route("/admin/quizzes")
@app.route("/admin/results")
@app.route("/profile")
@app.route("/dashboard/subjects")
@app.route("/dashboard/quizzes")
@app.route("/student/results")
def legacy_redirect():
    """Send old bookmarked URLs to their SPA equivalents."""
    return redirect(LEGACY_ROUTES.get(request.path, "/"))


@app.errorhandler(404)
def not_found(_error):
    if request.path.startswith("/api/"):
        return jsonify({"error": "Not found"}), 404
    return redirect("/")


if __name__ == "__main__":
    app.run(debug=True)
