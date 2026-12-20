import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent


def normalize_database_url(url):
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", "sqlite:///online_voting.db"))
SECRET_KEY = os.getenv("SECRET_KEY", "").strip()
FRONTEND_ORIGINS = os.getenv("FRONTEND_ORIGINS")
if FRONTEND_ORIGINS is None:
    FRONTEND_ORIGINS = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
FRONTEND_ORIGINS = [
    origin.strip() for origin in FRONTEND_ORIGINS.split(",") if origin.strip()
]


def is_https_origin(origin):
    parsed = urlsplit(origin)
    return (
        parsed.scheme == "https"
        and bool(parsed.netloc)
        and parsed.username is None
        and parsed.password is None
        and not parsed.path
        and not parsed.query
        and not parsed.fragment
        and origin == f"https://{parsed.netloc}"
    )


def _environment_bool(name, default="false"):
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


class Config:
    APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
    SECRET_KEY = SECRET_KEY or (
        None if APP_ENV == "production" else "development-only-change-me"
    )
    SQLALCHEMY_DATABASE_URI = DATABASE_URL
    AUTO_CREATE_DB = os.getenv(
        "AUTO_CREATE_DB", "true" if DATABASE_URL.startswith("sqlite:") else "false"
    ).strip().lower() == "true"
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}
    INITIAL_ADMIN_SETUP_KEY = os.getenv("INITIAL_ADMIN_SETUP_KEY", "")
    ADMIN_REGISTRATION_ENABLED = _environment_bool("ADMIN_REGISTRATION_ENABLED")
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH", 5 * 1024 * 1024))
    UPLOAD_FOLDER = os.getenv("UPLOAD_FOLDER", str(ROOT / "instance" / "uploads"))
    FRONTEND_ORIGINS = FRONTEND_ORIGINS
    ADMIN_PORTAL_URL = os.getenv("ADMIN_PORTAL_URL", "").strip().rstrip("/")
    MAIL_SERVER = os.getenv("MAIL_SERVER", "").strip()
    try:
        MAIL_PORT = int(os.getenv("MAIL_PORT", "587"))
    except ValueError:
        MAIL_PORT = 0
    MAIL_USERNAME = os.getenv("MAIL_USERNAME", "")
    MAIL_PASSWORD = os.getenv("MAIL_PASSWORD", "")
    MAIL_DEFAULT_SENDER = os.getenv("MAIL_DEFAULT_SENDER", "").strip()
    MAIL_TIMEOUT_SECONDS = int(os.getenv("MAIL_TIMEOUT_SECONDS", "10"))
    MAIL_USE_TLS = _environment_bool("MAIL_USE_TLS", "true")
    MAIL_USE_SSL = _environment_bool("MAIL_USE_SSL")
    PASSWORD_RESET_IP_RATE_LIMIT = int(os.getenv("PASSWORD_RESET_IP_RATE_LIMIT", "20"))
    PASSWORD_RESET_EMAIL_RATE_LIMIT = int(os.getenv("PASSWORD_RESET_EMAIL_RATE_LIMIT", "5"))
    PASSWORD_RESET_RATE_WINDOW_SECONDS = int(
        os.getenv("PASSWORD_RESET_RATE_WINDOW_SECONDS", "3600")
    )
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = os.getenv(
        "SESSION_COOKIE_SAMESITE", "None" if APP_ENV == "production" else "Lax"
    )
    SESSION_COOKIE_SECURE = _environment_bool("COOKIE_SECURE")
    CSRF_ENABLED = _environment_bool(
        "CSRF_ENABLED", "true" if APP_ENV == "production" else "false"
    )
    DEBUG = _environment_bool("FLASK_DEBUG")
