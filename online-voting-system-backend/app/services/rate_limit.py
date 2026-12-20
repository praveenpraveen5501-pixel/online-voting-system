import hashlib
import hmac
from datetime import timedelta

from sqlalchemy import case, delete
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from flask import current_app

from ..extensions import db
from ..models import PasswordResetRateLimit, utcnow


def consume_rate_limit(scope, identity, limit, window_seconds):
    if limit < 1 or window_seconds < 1:
        raise RuntimeError("Password reset rate-limit settings must be positive.")

    secret_key = current_app.config["SECRET_KEY"]
    key_hash = hmac.new(
        secret_key.encode("utf-8"),
        f"admin-password-reset:{scope}:{identity}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    now = utcnow()
    cutoff = now - timedelta(seconds=window_seconds)
    dialect = db.session.get_bind().dialect.name
    if dialect == "postgresql":
        insert = postgresql_insert
    elif dialect == "sqlite":
        insert = sqlite_insert
    else:
        raise RuntimeError(f"Unsupported rate-limit database dialect: {dialect}.")

    statement = insert(PasswordResetRateLimit).values(
        key_hash=key_hash,
        window_started_at=now,
        request_count=1,
    )
    reset_window = PasswordResetRateLimit.window_started_at <= cutoff
    statement = statement.on_conflict_do_update(
        index_elements=[PasswordResetRateLimit.key_hash],
        set_={
            "window_started_at": case(
                (reset_window, now),
                else_=PasswordResetRateLimit.window_started_at,
            ),
            "request_count": case(
                (reset_window, 1),
                else_=PasswordResetRateLimit.request_count + 1,
            ),
        },
    )
    count = db.session.execute(
        statement.returning(PasswordResetRateLimit.request_count)
    ).scalar_one()
    db.session.execute(
        delete(PasswordResetRateLimit).where(
            PasswordResetRateLimit.window_started_at
            < now - timedelta(seconds=window_seconds * 2)
        )
    )
    db.session.commit()
    return count > limit


def admin_password_reset_is_rate_limited(email, remote_address, config):
    email_limited = consume_rate_limit(
        "email",
        email,
        config["PASSWORD_RESET_EMAIL_RATE_LIMIT"],
        config["PASSWORD_RESET_RATE_WINDOW_SECONDS"],
    )
    ip_limited = consume_rate_limit(
        "ip",
        remote_address or "unknown",
        config["PASSWORD_RESET_IP_RATE_LIMIT"],
        config["PASSWORD_RESET_RATE_WINDOW_SECONDS"],
    )
    return email_limited or ip_limited
