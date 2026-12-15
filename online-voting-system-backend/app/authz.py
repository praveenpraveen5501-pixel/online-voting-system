from functools import wraps
from flask import session, jsonify
from .models import User

def current_user():
    uid = session.get("user_id")
    return db_user(uid) if uid else None

def db_user(uid):
    from .extensions import db
    return db.session.get(User, uid)

def roles_required(*roles):
    def decorator(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            user = current_user()
            if not user or user.account_status != "active":
                return jsonify({"error": "Authentication required"}), 401
            if user.role not in roles:
                return jsonify({"error": "Insufficient permissions"}), 403
            return fn(*args, **kwargs)
        return wrapped
    return decorator
