from flask import request, jsonify
from datetime import datetime
import re
from .extensions import db
from .models import AuditLog

def valid_email(value):
    return isinstance(value, str) and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value) is not None

def json_body():
    return request.get_json(silent=True) or {}

def parse_datetime(value):
    if not value:
        raise ValueError("Date/time is required")
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt
    except (ValueError, AttributeError):
        raise ValueError("Use ISO 8601 date/time, e.g. 2026-12-20T10:00:00+05:30")

def audit(user, action, description="", reference_id=None):
    db.session.add(AuditLog(actor_id=user.id if user else None,
        actor_role=user.role if user else "system", action=action,
        description=description, reference_id=str(reference_id) if reference_id else None))

def error(message, status=400):
    return jsonify({"error": message}), status
