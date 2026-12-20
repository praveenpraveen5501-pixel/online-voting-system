import smtplib
import ssl
from email.message import EmailMessage
from email.utils import parseaddr
from urllib.parse import quote, urlsplit

from ..config import is_https_origin
from ..helpers import valid_email


def admin_password_reset_email_is_configured(config):
    server = config.get("MAIL_SERVER", "").strip()
    sender = config.get("MAIL_DEFAULT_SENDER", "").strip()
    portal_url = config.get("ADMIN_PORTAL_URL", "").strip().rstrip("/")
    username = config.get("MAIL_USERNAME", "")
    password = config.get("MAIL_PASSWORD", "")
    port = config.get("MAIL_PORT")
    use_tls = config.get("MAIL_USE_TLS", False)
    use_ssl = config.get("MAIL_USE_SSL", False)

    if (
        not server
        or not sender
        or not portal_url
        or not isinstance(port, int)
        or not 1 <= port <= 65535
        or use_tls == use_ssl
        or bool(username) != bool(password)
    ):
        return False

    sender_address = parseaddr(sender)[1]
    if not valid_email(sender_address):
        return False

    parsed_portal_url = urlsplit(portal_url)
    if (
        parsed_portal_url.username is not None
        or parsed_portal_url.password is not None
        or parsed_portal_url.path
        or parsed_portal_url.query
        or parsed_portal_url.fragment
    ):
        return False

    if config.get("APP_ENV") == "production":
        return (
            is_https_origin(portal_url)
            and portal_url in config.get("FRONTEND_ORIGINS", [])
        )

    return (
        is_https_origin(portal_url)
        or (
            parsed_portal_url.scheme == "http"
            and parsed_portal_url.hostname in {"localhost", "127.0.0.1", "::1"}
            and bool(parsed_portal_url.netloc)
        )
    )


def send_admin_password_reset_email(config, recipient, token):
    reset_url = (
        f"{config['ADMIN_PORTAL_URL'].rstrip('/')}/admin/reset-password"
        f"#token={quote(token, safe='')}"
    )
    message = EmailMessage()
    message["Subject"] = "Reset your administrator password"
    message["From"] = config["MAIL_DEFAULT_SENDER"]
    message["To"] = recipient
    message.set_content(
        "A password reset was requested for your administrator account.\n\n"
        f"Use this single-use link within 15 minutes:\n{reset_url}\n\n"
        "If you did not request this change, you can ignore this message."
    )

    server = config["MAIL_SERVER"]
    port = config["MAIL_PORT"]
    timeout = config.get("MAIL_TIMEOUT_SECONDS", 10)
    context = ssl.create_default_context()

    if config["MAIL_USE_SSL"]:
        with smtplib.SMTP_SSL(
            server, port, timeout=timeout, context=context
        ) as client:
            _send_message(client, config, message)
        return

    with smtplib.SMTP(server, port, timeout=timeout) as client:
        client.ehlo()
        client.starttls(context=context)
        client.ehlo()
        _send_message(client, config, message)


def _send_message(client, config, message):
    username = config.get("MAIL_USERNAME", "")
    password = config.get("MAIL_PASSWORD", "")
    if username:
        client.login(username, password)
    client.send_message(message)
