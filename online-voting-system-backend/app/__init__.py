import os
from pathlib import Path
import secrets
import click
from flask import Flask, jsonify, request, session
from flask_cors import CORS
from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

load_dotenv()

from .config import Config, is_https_origin
from .extensions import db
from .helpers import audit
from .models import User

def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
    if app.config["APP_ENV"] == "production" and (
        not app.config.get("SECRET_KEY")
        or len(app.config["SECRET_KEY"]) < 32
        or app.config["SECRET_KEY"] == "development-only-change-me"
        or app.config["SECRET_KEY"].startswith("replace-this-")
    ):
        raise RuntimeError(
            "Set a unique SECRET_KEY of at least 32 characters when APP_ENV=production."
        )
    if app.config["APP_ENV"] == "production":
        if app.config.get("DEBUG"):
            raise RuntimeError("FLASK_DEBUG must be false when APP_ENV=production.")
        if not app.config["SQLALCHEMY_DATABASE_URI"].startswith(
            "postgresql+psycopg://"
        ):
            raise RuntimeError(
                "APP_ENV=production requires PostgreSQL through the Psycopg 3 driver."
            )
        if app.config.get("AUTO_CREATE_DB"):
            raise RuntimeError(
                "AUTO_CREATE_DB must be false in production; apply Alembic migrations."
            )
        origins = app.config["FRONTEND_ORIGINS"]
        if (
            len(origins) != 2
            or len(set(origins)) != 2
            or not all(is_https_origin(origin) for origin in origins)
        ):
            raise RuntimeError(
                "Production requires exactly two distinct HTTPS origins in FRONTEND_ORIGINS."
            )
        app.config.update(
            CSRF_ENABLED=True,
            SESSION_COOKIE_SECURE=True,
            SESSION_COOKIE_SAMESITE="None",
        )
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    CORS(
        app,
        supports_credentials=True,
        origins=app.config["FRONTEND_ORIGINS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )

    from flask_migrate import Migrate
    Migrate(app, db, compare_type=True)

    from .routes.auth import bp as auth_bp
    from .routes.voter import bp as voter_bp
    from .routes.voting import bp as voting_bp
    from .routes.admin import bp as admin_bp
    from .routes.auditor import bp as auditor_bp
    from .routes.results import bp as results_bp
    for bp in (auth_bp, voter_bp, voting_bp, admin_bp, auditor_bp, results_bp):
        app.register_blueprint(bp)

    @app.before_request
    def enforce_csrf():
        if (
            not app.config["CSRF_ENABLED"]
            or request.method in {"GET", "HEAD", "OPTIONS"}
            or not request.path.startswith("/api/")
        ):
            return None

        expected = session.get("_csrf_token")
        supplied = request.headers.get("X-CSRF-Token", "")
        if (
            not isinstance(expected, str)
            or not supplied
            or not secrets.compare_digest(expected, supplied)
        ):
            return jsonify({"error": "CSRF token missing or invalid"}), 403
        return None

    @app.get("/api/auth/csrf")
    def csrf_token():
        token = session.get("_csrf_token")
        if not isinstance(token, str):
            token = secrets.token_urlsafe(32)
            session["_csrf_token"] = token
        response = jsonify({"csrf_token": token})
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/api/health")
    def health():
        try:
            with db.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        except SQLAlchemyError as exc:
            app.logger.error("Database health check failed (%s).", type(exc).__name__)
            return jsonify({
                "status": "unavailable",
                "database": "unavailable",
                "service": "online-voting-system-backend",
            }), 503
        return jsonify({
            "status": "ok",
            "database": "ok",
            "service": "online-voting-system-backend",
        })

    @app.errorhandler(404)
    def not_found(_):
        return jsonify({"error": "Resource not found"}), 404

    @app.errorhandler(413)
    def too_large(_):
        return jsonify({"error": "Uploaded file is too large"}), 413

    @app.cli.command("admin-reset-password")
    @click.option("--email", prompt="Admin email")
    def reset_admin_password(email):
        """Reset an administrator password for local SQLite development."""
        if not app.config["DEBUG"] or not app.config["SQLALCHEMY_DATABASE_URI"].startswith("sqlite:"):
            raise click.ClickException(
                "This command is available only with FLASK_DEBUG=true and a SQLite database."
            )

        user = User.query.filter_by(email=email.strip().lower(), role="admin").first()
        if not user:
            raise click.ClickException("No administrator exists with that email address.")

        password = click.prompt("New password", hide_input=True, confirmation_prompt=True)
        if len(password) < 12:
            raise click.ClickException("Password must be at least 12 characters.")

        user.set_password(password)
        audit(user, "admin_password_reset_local", "Administrator password reset using the local development CLI")
        db.session.commit()
        click.echo("Administrator password updated.")

    if app.config["AUTO_CREATE_DB"]:
        with app.app_context():
            db.create_all()

    return app
