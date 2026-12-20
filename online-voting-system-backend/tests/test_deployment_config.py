import pytest

from app import create_app
from app.config import normalize_database_url


@pytest.mark.parametrize(
    ("database_url", "expected"),
    [
        ("postgres://user:pass@host/db", "postgresql+psycopg://user:pass@host/db"),
        ("postgresql://user:pass@host/db", "postgresql+psycopg://user:pass@host/db"),
        ("sqlite:///online_voting.db", "sqlite:///online_voting.db"),
    ],
)
def test_database_url_uses_the_configured_postgresql_driver(database_url, expected):
    assert normalize_database_url(database_url) == expected


@pytest.mark.parametrize("secret_key", [None, "", "replace-this-with-a-long-random-secret"])
def test_production_requires_a_non_placeholder_secret_key(secret_key):
    with pytest.raises(RuntimeError, match="unique SECRET_KEY"):
        create_app({"APP_ENV": "production", "SECRET_KEY": secret_key})


def test_production_requires_a_32_character_secret_key():
    with pytest.raises(RuntimeError, match="at least 32 characters"):
        create_app(
            {
                "APP_ENV": "production",
                "SECRET_KEY": "short-production-key",
                "SQLALCHEMY_DATABASE_URI": "postgresql+psycopg://user:pass@host/db",
            }
        )
