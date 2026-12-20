import pytest

from app import create_app


ADMIN_ORIGIN = "https://admin.example.test"
VOTER_ORIGIN = "https://voter.example.test"


def test_cors_allows_only_the_two_configured_portals(client):
    for origin in (ADMIN_ORIGIN, VOTER_ORIGIN):
        response = client.get("/api/health", headers={"Origin": origin})
        assert response.headers["Access-Control-Allow-Origin"] == origin
        assert response.headers["Access-Control-Allow-Credentials"] == "true"

    rejected = client.get(
        "/api/health",
        headers={"Origin": "https://untrusted.example.test"},
    )
    assert "Access-Control-Allow-Origin" not in rejected.headers


def test_cors_preflight_allows_csrf_header_for_configured_portal(client):
    response = client.options(
        "/api/auth/login",
        headers={
            "Origin": ADMIN_ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-csrf-token",
        },
    )

    assert response.headers["Access-Control-Allow-Origin"] == ADMIN_ORIGIN
    assert "x-csrf-token" in response.headers["Access-Control-Allow-Headers"].lower()


def test_csrf_rejects_missing_or_invalid_tokens_and_rotates_after_login(app, client):
    app.config["CSRF_ENABLED"] = True

    missing = client.post("/api/auth/logout")
    assert missing.status_code == 403

    token_response = client.get("/api/auth/csrf")
    assert token_response.status_code == 200
    assert token_response.headers["Cache-Control"] == "no-store"
    old_token = token_response.json["csrf_token"]

    login_response = client.post(
        "/api/auth/login",
        json={"email": "admin@test.local", "password": "Password123!"},
        headers={"X-CSRF-Token": old_token},
    )
    assert login_response.status_code == 200

    new_token = client.get("/api/auth/csrf").json["csrf_token"]
    assert new_token != old_token
    assert client.post(
        "/api/auth/logout",
        headers={"X-CSRF-Token": old_token},
    ).status_code == 403
    assert client.post(
        "/api/auth/logout",
        headers={"X-CSRF-Token": new_token},
    ).status_code == 200


def test_production_requires_two_https_origins_and_secure_csrf_cookies(tmp_path):
    with pytest.raises(RuntimeError, match="exactly two distinct HTTPS origins"):
        create_app(
            {
                "APP_ENV": "production",
                "SECRET_KEY": "production-test-secret-with-at-least-32-characters",
                "FRONTEND_ORIGINS": ["http://admin.example.test", VOTER_ORIGIN],
                "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://user:pass@db.example.test/app",
                "AUTO_CREATE_DB": False,
                "DEBUG": False,
                "UPLOAD_FOLDER": str(tmp_path / "uploads-invalid"),
            }
        )

    app = create_app(
        {
            "APP_ENV": "production",
            "SECRET_KEY": "production-test-secret-with-at-least-32-characters",
            "FRONTEND_ORIGINS": [ADMIN_ORIGIN, VOTER_ORIGIN],
            "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://user:pass@db.example.test/app",
            "AUTO_CREATE_DB": False,
            "DEBUG": False,
            "UPLOAD_FOLDER": str(tmp_path / "uploads-valid"),
        }
    )
    response = app.test_client().get("/api/auth/csrf")
    cookie = response.headers["Set-Cookie"]

    assert app.config["CSRF_ENABLED"] is True
    assert app.config["SESSION_COOKIE_SECURE"] is True
    assert app.config["SESSION_COOKIE_SAMESITE"] == "None"
    assert "HttpOnly" in cookie
    assert "Secure" in cookie
    assert "SameSite=None" in cookie


def test_production_rejects_sqlite_debug_and_automatic_schema_creation(tmp_path):
    base_config = {
        "APP_ENV": "production",
        "SECRET_KEY": "production-test-secret-with-at-least-32-characters",
        "FRONTEND_ORIGINS": [ADMIN_ORIGIN, VOTER_ORIGIN],
        "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://user:pass@db.example.test/app",
        "AUTO_CREATE_DB": False,
        "DEBUG": False,
        "UPLOAD_FOLDER": str(tmp_path / "uploads"),
    }

    with pytest.raises(RuntimeError, match="requires PostgreSQL"):
        create_app({**base_config, "SQLALCHEMY_DATABASE_URI": "sqlite:///local.db"})
    with pytest.raises(RuntimeError, match="FLASK_DEBUG must be false"):
        create_app({**base_config, "DEBUG": True})
    with pytest.raises(RuntimeError, match="AUTO_CREATE_DB must be false"):
        create_app({**base_config, "AUTO_CREATE_DB": True})
