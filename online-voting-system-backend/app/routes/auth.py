import hashlib
import ipaddress
import secrets
import smtplib
from datetime import timedelta, timezone
from flask import Blueprint, current_app, request, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from ..extensions import db
from ..models import AdminPasswordResetToken, User, VoterProfile, OTPVerification, utcnow
from ..helpers import json_body, error, audit, valid_email
from ..services.email_service import (
    admin_password_reset_email_is_configured,
    send_admin_password_reset_email,
)
from ..services.rate_limit import admin_password_reset_is_rate_limited

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

def _local_password_recovery_enabled():
    if not current_app.config["DEBUG"] or not current_app.config["SQLALCHEMY_DATABASE_URI"].startswith("sqlite:"):
        return False
    try:
        return ipaddress.ip_address(request.remote_addr).is_loopback
    except (TypeError, ValueError):
        return False

def _local_admin_registration_enabled():
    if (
        not current_app.config.get("ADMIN_REGISTRATION_ENABLED", False)
        or not current_app.config["DEBUG"]
        or not current_app.config["SQLALCHEMY_DATABASE_URI"].startswith("sqlite:")
    ):
        return False
    try:
        return ipaddress.ip_address(request.remote_addr).is_loopback
    except (TypeError, ValueError):
        return False

@bp.post("/register")
def register():
    data = json_body()
    name, email, password = data.get("full_name", "").strip(), data.get("email", "").strip().lower(), data.get("password", "")
    if not name or not email or len(password) < 8:
        return error("Full name, valid email and password of at least 8 characters are required")
    if User.query.filter_by(email=email).first():
        return error("Email is already registered", 409)
    user = User(full_name=name, email=email, phone=data.get("phone"), role="voter")
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    profile = VoterProfile(user_id=user.id, voter_reference="VTR-" + secrets.token_hex(5).upper(),
                           verification_details=data.get("verification_details"))
    db.session.add(profile)
    audit(user, "voter_registered", "New voter registration")
    db.session.commit()
    return jsonify({"message": "Registration successful; verification is pending", "user": user.public_dict()}), 201

@bp.post("/login")
def login():
    data = json_body()
    email = data.get("email", "")
    password = data.get("password", "")
    if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
        return error("Email and password are required")
    user = User.query.filter_by(email=email.strip().lower()).first()
    if not user or not user.check_password(password):
        return error("Invalid email or password", 401)
    if user.account_status != "active":
        return error("Account is not active", 403)
    session.clear()
    session["user_id"] = user.id
    session["_csrf_token"] = secrets.token_urlsafe(32)
    audit(user, "login", "User logged in")
    db.session.commit()
    return jsonify({"message": "Login successful", "user": user.public_dict()})

@bp.post("/logout")
def logout():
    session.clear()
    return jsonify({"message": "Logged out"})

@bp.get("/me")
def me():
    from ..authz import current_user
    user = current_user()
    if not user: return error("Authentication required", 401)
    return jsonify({"user": user.public_dict()})

@bp.get("/admin-setup-status")
def admin_setup_status():
    admin_exists = User.query.filter_by(role="admin").first() is not None
    setup_key = current_app.config.get("INITIAL_ADMIN_SETUP_KEY", "")
    return jsonify({
        "admin_exists": admin_exists,
        "setup_allowed": not admin_exists,
        "setup_key_configured": isinstance(setup_key, str) and len(setup_key) >= 32,
        "registration_allowed": _local_admin_registration_enabled(),
    })

@bp.post("/admin-setup")
def admin_setup():
    if User.query.filter_by(role="admin").first() is not None:
        return error("Initial admin setup is disabled because an administrator already exists", 403)

    data = json_body()
    expected_setup_key = current_app.config.get("INITIAL_ADMIN_SETUP_KEY", "")
    supplied_setup_key = data.get("setup_key", "")
    if not isinstance(expected_setup_key, str) or len(expected_setup_key) < 32:
        return error("Initial admin setup is not configured with a secure key. Set INITIAL_ADMIN_SETUP_KEY on the backend.", 403)
    if not isinstance(supplied_setup_key, str) or not secrets.compare_digest(supplied_setup_key, expected_setup_key):
        return error("Initial setup key is invalid", 403)

    name = data.get("full_name", "")
    email = data.get("email", "")
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")

    if not isinstance(name, str) or not name.strip() or not valid_email(email):
        return error("Full name and a valid email address are required")
    name, email = name.strip(), email.strip().lower()
    if not isinstance(password, str) or not 12 <= len(password) <= 128:
        return error("Password must be between 12 and 128 characters")
    if not isinstance(confirm_password, str):
        return error("Passwords do not match")
    if password != confirm_password:
        return error("Passwords do not match")
    if User.query.filter_by(email=email).first():
        return error("Email is already registered", 409)

    user = User(full_name=name, email=email, role="admin", account_status="active")
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    audit(user, "initial_admin_created", "Initial administrator account created", user.id)
    db.session.commit()
    return jsonify({
        "message": "Initial administrator account created successfully",
        "user": user.public_dict(),
    }), 201

@bp.post("/admin-register")
def register_admin():
    if not _local_admin_registration_enabled():
        return error(
            "Admin registration is only enabled for explicitly configured local development.",
            403,
        )

    data = json_body()
    name = data.get("full_name", "")
    email = data.get("email", "")
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")

    if not isinstance(name, str) or not name.strip() or not valid_email(email):
        return error("Full name and a valid email address are required")
    name, email = name.strip(), email.strip().lower()
    if not isinstance(password, str) or not 12 <= len(password) <= 128:
        return error("Password must be between 12 and 128 characters")
    if not isinstance(confirm_password, str) or password != confirm_password:
        return error("Passwords do not match")
    if User.query.filter_by(email=email).first():
        return error("Email is already registered", 409)

    user = User(full_name=name, email=email, role="admin", account_status="active")
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    audit(user, "admin_registered_local", "Administrator account created through local registration", user.id)
    db.session.commit()
    return jsonify({
        "message": "Administrator account created successfully. Please sign in.",
        "user": user.public_dict(),
    }), 201

@bp.post("/admin/request-password-reset")
def request_admin_password_reset():
    data = json_body()
    email = data.get("email", "")
    if not valid_email(email):
        return error("A valid administrator email address is required")

    email = email.strip().lower()
    email_delivery_configured = admin_password_reset_email_is_configured(
        current_app.config
    )
    local_recovery_enabled = _local_password_recovery_enabled()
    if not email_delivery_configured and not local_recovery_enabled:
        response = jsonify({
            "error": "Administrator password recovery is unavailable because email delivery is not configured."
        })
        response.headers["Cache-Control"] = "no-store"
        return response, 503

    if admin_password_reset_is_rate_limited(
        email,
        request.remote_addr,
        current_app.config,
    ):
        response = jsonify({
            "error": "Too many password reset requests. Please try again later."
        })
        response.headers["Cache-Control"] = "no-store"
        return response, 429

    user = User.query.filter_by(
        email=email,
        role="admin",
        account_status="active",
    ).first()

    if email_delivery_configured:
        if user:
            now = utcnow()
            AdminPasswordResetToken.query.filter_by(
                user_id=user.id,
                consumed_at=None,
            ).update(
                {AdminPasswordResetToken.consumed_at: now},
                synchronize_session=False,
            )
            token = secrets.token_urlsafe(32)
            reset_record = AdminPasswordResetToken(
                user_id=user.id,
                token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
                expires_at=now + timedelta(minutes=15),
            )
            db.session.add(reset_record)
            audit(user, "admin_password_reset_requested", "Administrator password reset requested")
            db.session.commit()

            try:
                send_admin_password_reset_email(current_app.config, email, token)
            except (OSError, smtplib.SMTPException) as exc:
                current_app.logger.warning(
                    "Administrator password reset email delivery failed (%s).",
                    type(exc).__name__,
                )
                reset_record.consumed_at = utcnow()
                db.session.commit()

        response = jsonify({
            "message": (
                "If an active administrator account matches this address, "
                "password reset instructions will be sent."
            )
        })
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
        return response, 202

    if not user:
        return error("No administrator exists with that email address", 404)

    now = utcnow()
    AdminPasswordResetToken.query.filter_by(user_id=user.id, consumed_at=None).update(
        {AdminPasswordResetToken.consumed_at: now},
        synchronize_session=False,
    )
    token = secrets.token_urlsafe(32)
    reset_record = AdminPasswordResetToken(
        user_id=user.id,
        token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest(),
        expires_at=now + timedelta(minutes=15),
    )
    db.session.add(reset_record)
    audit(user, "admin_password_reset_requested_local", "Local development password reset requested")
    db.session.commit()

    response = jsonify({
        "message": "A local development reset token was created. It expires in 15 minutes; no email was sent.",
        "reset_token": token,
        "expires_at": reset_record.expires_at.isoformat(),
    })
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return response

@bp.post("/admin/reset-password")
def reset_admin_password():
    data = json_body()
    token = data.get("token", "")
    password = data.get("password", "")
    confirm_password = data.get("confirm_password", "")

    if not isinstance(token, str) or not token.strip():
        return error("A valid reset token is required")
    if not isinstance(password, str) or not 12 <= len(password) <= 128:
        return error("Password must be between 12 and 128 characters")
    if not isinstance(confirm_password, str) or password != confirm_password:
        return error("Passwords do not match")

    token_hash = hashlib.sha256(token.strip().encode("utf-8")).hexdigest()
    reset_record = AdminPasswordResetToken.query.filter_by(token_hash=token_hash).first()
    if not reset_record or reset_record.consumed_at is not None:
        return error("Reset token is invalid or has already been used", 400)

    expires_at = reset_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    now = utcnow()
    if expires_at <= now:
        return error("Reset token has expired", 400)

    claimed = AdminPasswordResetToken.query.filter_by(
        id=reset_record.id,
        consumed_at=None,
    ).update(
        {AdminPasswordResetToken.consumed_at: now},
        synchronize_session=False,
    )
    if claimed != 1:
        return error("Reset token is invalid or has already been used", 400)

    user = db.session.get(User, reset_record.user_id)
    if not user or user.role != "admin":
        db.session.rollback()
        return error("Reset token is invalid or has already been used", 400)

    user.set_password(password)
    audit(user, "admin_password_reset_completed", "Administrator password reset completed")
    db.session.commit()
    session.clear()
    response = jsonify({"message": "Administrator password reset successfully. Please sign in."})
    response.headers["Cache-Control"] = "no-store"
    return response

@bp.post("/send-otp")
def send_otp():
    # Demo endpoint: creates an OTP hash but intentionally does not expose/send the OTP.
    # Configure an SMTP provider before using this flow outside local development.
    data = json_body()
    user = User.query.filter_by(email=data.get("email", "").lower()).first()
    if not user: return error("Account not found", 404)
    code = f"{secrets.randbelow(1000000):06d}"
    otp = OTPVerification(user_id=user.id, otp_hash=generate_password_hash(code),
                          expires_at=utcnow() + timedelta(minutes=5))
    db.session.add(otp)
    db.session.commit()
    return jsonify({"message": "OTP generated. SMTP delivery is not configured; configure a mail provider before use."}), 501

@bp.post("/verify-otp")
def verify_otp():
    return error("OTP verification is disabled until an SMTP delivery provider is configured", 501)
