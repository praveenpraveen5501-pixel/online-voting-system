from flask import Blueprint, jsonify
from ..authz import roles_required
from ..models import Election, AuditLog, ElectionEligibility, Ballot
from ..extensions import db
from ..services.results_service import result_data

bp = Blueprint("auditor", __name__, url_prefix="/api/auditor")

@bp.get("/dashboard")
@roles_required("auditor")
def dashboard():
    return jsonify({"elections": Election.query.count(), "ballots_recorded": Ballot.query.count()})

@bp.get("/elections")
@roles_required("auditor")
def elections():
    return jsonify({"elections": [e.public_dict() for e in Election.query.all()]})

@bp.get("/elections/<int:election_id>/results")
@roles_required("auditor")
def election_results(election_id):
    payload = result_data(election_id, allow_unpublished=True)
    if payload is None: return jsonify({"error": "Election not found"}), 404
    return jsonify(payload)

@bp.get("/audit-logs")
@roles_required("auditor")
def audit_logs():
    rows = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(500).all()
    return jsonify({"audit_logs": [{"id": x.id, "actor_role": x.actor_role, "action": x.action,
        "description": x.description, "reference_id": x.reference_id, "timestamp": x.timestamp.isoformat()} for x in rows]})
