import os


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "mere_desh_ki_dhartiiiiiiii")
    SQLALCHEMY_DATABASE_URI = os.environ.get("DATABASE_URL", "sqlite:///quiz_master.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # ---------- Flask-Security ----------
    SECURITY_PASSWORD_SALT = os.environ.get("SECURITY_PASSWORD_SALT", "quiz-master-password-salt")
    SECURITY_PASSWORD_HASH = "argon2"
    SECURITY_USER_IDENTITY_ATTRIBUTES = [{"username": {"case_insensitive": False}}]
    SECURITY_CSRF_PROTECT = False

    # ---------- API access tokens ----------
    # Lifetime of a signed access token (1 day)
    TOKEN_MAX_AGE = int(os.environ.get("TOKEN_MAX_AGE", 60 * 60 * 24))
