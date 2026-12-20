import hashlib
import smtplib
from unittest.mock import patch

from app.models import AdminPasswordResetToken, PasswordResetRateLimit, User


def configure_mail(app):
    app.config.update(
        APP_ENV="production",
        FRONTEND_ORIGINS=[
            "https://admin.example.test",
            "https://voter.example.test",
        ],
        ADMIN_PORTAL_URL="https://admin.example.test",
        MAIL_SERVER="smtp.example.test",
        MAIL_PORT=587,
        MAIL_USERNAME="smtp-user",
        MAIL_PASSWORD="smtp-password-for-tests",
        MAIL_DEFAULT_SENDER="Online Voting System <noreply@example.test>",
        MAIL_USE_TLS=True,
        MAIL_USE_SSL=False,
        PASSWORD_RESET_IP_RATE_LIMIT=20,
        PASSWORD_RESET_EMAIL_RATE_LIMIT=5,
        PASSWORD_RESET_RATE_WINDOW_SECONDS=3600,
    )


def request_reset(client, email):
    return client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": email},
    )


def test_email_recovery_is_generic_and_only_stores_a_hashed_token(app, client):
    configure_mail(app)
    with patch("app.routes.auth.send_admin_password_reset_email") as send_email:
        known = request_reset(client, "admin@test.local")
        unknown = request_reset(client, "unknown@test.local")

    assert known.status_code == unknown.status_code == 202
    assert known.json == unknown.json
    assert "reset_token" not in known.json
    assert known.headers["Cache-Control"] == "no-store"
    send_email.assert_called_once()

    token = send_email.call_args.args[2]
    reset_record = AdminPasswordResetToken.query.one()
    assert reset_record.token_hash == hashlib.sha256(token.encode()).hexdigest()
    assert reset_record.token_hash != token

    reset = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": token,
            "password": "RecoveredAdminPassword456!",
            "confirm_password": "RecoveredAdminPassword456!",
        },
    )
    assert reset.status_code == 200
    assert User.query.filter_by(email="admin@test.local").one().check_password(
        "RecoveredAdminPassword456!"
    )

    reused = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": token,
            "password": "AnotherAdminPassword789!",
            "confirm_password": "AnotherAdminPassword789!",
        },
    )
    assert reused.status_code == 400


def test_email_delivery_failure_consumes_token_without_logging_token_or_message(
    app, client, caplog
):
    configure_mail(app)
    with patch(
        "app.routes.auth.send_admin_password_reset_email",
        side_effect=smtplib.SMTPException("sensitive provider response"),
    ) as send_email:
        response = request_reset(client, "admin@test.local")

    token = send_email.call_args.args[2]
    reset_record = AdminPasswordResetToken.query.one()
    assert response.status_code == 202
    assert reset_record.consumed_at is not None
    assert token not in caplog.text
    assert "sensitive provider response" not in caplog.text
    assert "SMTPException" in caplog.text


def test_password_reset_email_uses_fragment_token_and_tls(app):
    from app.services.email_service import send_admin_password_reset_email

    configure_mail(app)

    class FakeSMTP:
        def __init__(self):
            self.message = None
            self.started_tls = False

        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def ehlo(self):
            return None

        def starttls(self, context):
            self.started_tls = context.check_hostname

        def login(self, username, password):
            assert username == "smtp-user"
            assert password == "smtp-password-for-tests"

        def send_message(self, message):
            self.message = message

    smtp = FakeSMTP()
    with patch("app.services.email_service.smtplib.SMTP", return_value=smtp):
        send_admin_password_reset_email(
            app.config,
            "admin@test.local",
            "single-use-test-token",
        )

    assert smtp.started_tls is True
    assert "https://admin.example.test/admin/reset-password#token=single-use-test-token" in smtp.message.get_content()


def test_password_recovery_is_rate_limited_by_email_and_ip(app, client):
    configure_mail(app)
    app.config["PASSWORD_RESET_EMAIL_RATE_LIMIT"] = 2
    app.config["PASSWORD_RESET_IP_RATE_LIMIT"] = 10

    first = request_reset(client, "unknown@test.local")
    second = request_reset(client, "unknown@test.local")
    third = request_reset(client, "unknown@test.local")

    assert first.status_code == 202
    assert second.status_code == 202
    assert third.status_code == 429
    assert "too many" in third.json["error"].lower()
    assert PasswordResetRateLimit.query.count() == 2
    assert all(
        "unknown@test.local" not in row.key_hash and "127.0.0.1" not in row.key_hash
        for row in PasswordResetRateLimit.query.all()
    )


def test_partial_or_insecure_mail_configuration_disables_recovery(app, client):
    configure_mail(app)
    app.config["MAIL_PASSWORD"] = ""
    app.config["MAIL_USE_TLS"] = False

    response = request_reset(client, "admin@test.local")

    assert response.status_code == 503
    assert "reset_token" not in response.json
    assert AdminPasswordResetToken.query.count() == 0
