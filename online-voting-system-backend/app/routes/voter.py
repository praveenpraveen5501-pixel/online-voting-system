from flask import Blueprint, jsonify
from ..authz import roles_required, current_user
from ..extensions import db
from ..models import Election, Candidate, VoterProfile, ElectionEligibility, Notification
from ..helpers import json_body, error

bp = Blueprint("voter", __name__, url_prefix="/api/voter")

@bp.get("/profile")
@roles_required("voter")
def profile():
    user = current_user()
    p = VoterProfile.query.filter_by(user_id=user.id).first()
    return jsonify({"user": user.public_dict(), "verification_status": p.verification_status if p else None,
                    "voter_reference": p.voter_reference if p else None})

@bp.put("/profile")
@roles_required("voter")
def update_profile():
    user = current_user()
    data = json_body()
    user.full_name = data.get("full_name", user.full_name)
    user.phone = data.get("phone", user.phone)
    db.session.commit()
    return jsonify({"message": "Profile updated", "user": user.public_dict()})

@bp.get("/elections")
@roles_required("voter")
def elections():
    return jsonify({"elections": [e.public_dict() for e in Election.query.order_by(Election.start_time.desc()).all()]})

@bp.get("/elections/<int:election_id>")
@roles_required("voter")
def election_detail(election_id):
    e = db.session.get(Election, election_id)
    if not e: return error("Election not found", 404)
    return jsonify(e.public_dict())

@bp.get("/elections/<int:election_id>/candidates")
@roles_required("voter")
def candidates(election_id):
    if not db.session.get(Election, election_id): return error("Election not found", 404)
    rows = Candidate.query.filter_by(election_id=election_id).all()
    return jsonify({"candidates": [{"id": c.id, "name": c.name, "photo": c.photo,
        "description": c.description, "manifesto": c.manifesto} for c in rows]})

@bp.get("/elections/<int:election_id>/voting-status")
@roles_required("voter")
def voting_status(election_id):
    user = current_user()
    row = ElectionEligibility.query.filter_by(election_id=election_id, voter_id=user.id).first()
    return jsonify({"eligible": bool(row and row.eligibility_status == "eligible"),
                    "has_voted": bool(row and row.has_voted)})

@bp.get("/notifications")
@roles_required("voter")
def notifications():
    user = current_user()
    rows = Notification.query.filter_by(user_id=user.id).order_by(Notification.created_at.desc()).all()
    return jsonify({"notifications": [{"id": n.id, "title": n.title, "message": n.message,
        "is_read": n.is_read, "created_at": n.created_at.isoformat()} for n in rows]})
