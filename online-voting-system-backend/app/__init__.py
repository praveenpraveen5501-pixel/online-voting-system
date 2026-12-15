import os
from pathlib import Path
import click
from flask import Flask, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from .config import Config
from .extensions import db
from .helpers import audit
from .models import User

def create_app(test_config=None):
    load_dotenv()
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    Path(app.config["UPLOAD_FOLDER"]).mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    CORS(app, supports_credentials=True, origins=[app.config["FRONTEND_ORIGIN"]])

    from .routes.auth import bp as auth_bp
    from .routes.voter import bp as voter_bp
    from .routes.voting import bp as voting_bp
    from .routes.admin import bp as admin_bp
    from .routes.auditor import bp as auditor_bp
    from .routes.results import bp as results_bp
    for bp in (auth_bp, voter_bp, voting_bp, admin_bp, auditor_bp, results_bp):
        app.register_blueprint(bp)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "online-voting-system-backend"})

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

    with app.app_context():
        db.create_all()

    return app
