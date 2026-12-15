import os
from pathlib import Path
from werkzeug.utils import secure_filename
from flask import Blueprint, jsonify, request, current_app
from ..authz import roles_required, current_user
from ..extensions import db
from ..models import AdminPasswordResetToken, User, Election, Candidate, VoterProfile, ElectionEligibility, Ballot, Notification, utcnow
from ..helpers import json_body, parse_datetime, error, audit, valid_email

bp = Blueprint("admin", __name__, url_prefix="/api/admin")
ALLOWED_CATEGORIES = {"College", "Department", "Community", "Club"}

@bp.get("/dashboard")
@roles_required("admin")
def dashboard():
    return jsonify({"voters": User.query.filter_by(role="voter").count(),
        "elections": Election.query.count(), "candidates": Candidate.query.count(),
        "ballots_cast": Ballot.query.count(),
        "active_elections": sum(1 for e in Election.query.all() if e.current_status() == "active")})

@bp.post("/administrators")
@roles_required("admin")
def create_administrator():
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
    audit(current_user(), "administrator_created", f"Administrator account created for {email}", user.id)
    db.session.commit()
    return jsonify({
        "message": "Administrator account created successfully",
        "user": user.public_dict(),
    }), 201

@bp.post("/change-password")
@roles_required("admin")
def change_password():
    data = json_body()
    current_password = data.get("current_password", "")
    new_password = data.get("new_password", "")
    confirm_password = data.get("confirm_password", "")
    user = current_user()

    if not isinstance(current_password, str) or not user.check_password(current_password):
        return error("Current password is incorrect", 403)
    if not isinstance(new_password, str) or not 12 <= len(new_password) <= 128:
        return error("New password must be between 12 and 128 characters")
    if not isinstance(confirm_password, str) or new_password != confirm_password:
        return error("Passwords do not match")
    if user.check_password(new_password):
        return error("New password must be different from the current password")

    user.set_password(new_password)
    AdminPasswordResetToken.query.filter_by(user_id=user.id, consumed_at=None).update(
        {AdminPasswordResetToken.consumed_at: utcnow()},
        synchronize_session=False,
    )
    audit(user, "admin_password_changed", "Administrator changed their password")
    db.session.commit()
    return jsonify({"message": "Password updated successfully"})

@bp.get("/voters")
@roles_required("admin")
def voters():
    rows = User.query.filter_by(role="voter").order_by(User.created_at.desc()).all()
    result = []
    for u in rows:
        p = VoterProfile.query.filter_by(user_id=u.id).first()
        result.append({**u.public_dict(), "verification_status": p.verification_status if p else None})
    return jsonify({"voters": result})

@bp.put("/voters/<int:user_id>/verify")
@roles_required("admin")
def verify_voter(user_id):
    user = db.session.get(User, user_id)
    p = VoterProfile.query.filter_by(user_id=user_id).first()
    if not user or not p: return error("Voter not found", 404)
    status = json_body().get("status")
    if status not in {"approved", "rejected", "pending"}: return error("Status must be approved, rejected or pending")
    p.verification_status = status
    from ..models import utcnow
    p.verified_at = utcnow() if status == "approved" else None
    audit(current_user(), "voter_verification_changed", f"Verification set to {status}", user_id)
    db.session.commit()
    return jsonify({"message": "Verification updated", "status": status})

@bp.get("/elections")
@roles_required("admin")
def list_elections():
    return jsonify({"elections": [e.public_dict() for e in Election.query.all()]})

@bp.post("/elections")
@roles_required("admin")
def create_election():
    d = json_body()
    try:
        start, end = parse_datetime(d.get("start_time")), parse_datetime(d.get("end_time"))
        if end <= start: return error("End time must be after start time")
        category = d.get("category", "Community")
        if category not in ALLOWED_CATEGORIES: return error("Invalid election category")
        e = Election(title=d.get("title", "").strip(), description=d.get("description", ""),
            category=category, start_time=start, end_time=end, created_by=current_user().id)
        if not e.title: return error("Election title is required")
        db.session.add(e); db.session.flush()
        audit(current_user(), "election_created", e.title, e.id)
        db.session.commit()
        return jsonify(e.public_dict()), 201
    except ValueError as exc: return error(str(exc))

@bp.put("/elections/<int:election_id>")
@roles_required("admin")
def update_election(election_id):
    e = db.session.get(Election, election_id)
    if not e: return error("Election not found", 404)
    d = json_body()
    if e.current_status() != "upcoming": return error("Only upcoming elections can be edited", 403)
    e.title = d.get("title", e.title)
    e.description = d.get("description", e.description)
    try:
        if "start_time" in d: e.start_time = parse_datetime(d["start_time"])
        if "end_time" in d: e.end_time = parse_datetime(d["end_time"])
    except ValueError as exc: return error(str(exc))
    if e.end_time <= e.start_time: return error("End time must be after start time")
    audit(current_user(), "election_updated", e.title, e.id); db.session.commit()
    return jsonify(e.public_dict())

@bp.delete("/elections/<int:election_id>")
@roles_required("admin")
def delete_election(election_id):
    e = db.session.get(Election, election_id)
    if not e: return error("Election not found", 404)
    if e.current_status() != "upcoming" or Ballot.query.filter_by(election_id=e.id).count():
        return error("Only upcoming elections without ballots can be deleted", 403)
    Candidate.query.filter_by(election_id=e.id).delete()
    ElectionEligibility.query.filter_by(election_id=e.id).delete()
    db.session.delete(e); audit(current_user(), "election_deleted", e.title, e.id); db.session.commit()
    return jsonify({"message": "Election deleted"})

@bp.post("/elections/<int:election_id>/candidates")
@roles_required("admin")
def add_candidate(election_id):
    e = db.session.get(Election, election_id)
    d = json_body()
    if not e: return error("Election not found", 404)
    if e.current_status() != "upcoming": return error("Candidates can only be managed before an election starts", 403)
    name = d.get("name", "").strip()
    if not name: return error("Candidate name is required")
    c = Candidate(election_id=e.id, name=name, description=d.get("description", ""), manifesto=d.get("manifesto", ""))
    db.session.add(c); db.session.commit()
    return jsonify({"id": c.id, "name": c.name, "election_id": c.election_id}), 201

@bp.put("/candidates/<int:candidate_id>")
@roles_required("admin")
def update_candidate(candidate_id):
    c = db.session.get(Candidate, candidate_id)
    if not c: return error("Candidate not found", 404)
    if Election.query.get(c.election_id).current_status() != "upcoming": return error("Election has started", 403)
    d = json_body()
    c.name = d.get("name", c.name); c.description = d.get("description", c.description); c.manifesto = d.get("manifesto", c.manifesto)
    db.session.commit()
    return jsonify({"message": "Candidate updated"})

@bp.delete("/candidates/<int:candidate_id>")
@roles_required("admin")
def delete_candidate(candidate_id):
    c = db.session.get(Candidate, candidate_id)
    if not c: return error("Candidate not found", 404)
    if Election.query.get(c.election_id).current_status() != "upcoming": return error("Election has started", 403)
    db.session.delete(c); db.session.commit()
    return jsonify({"message": "Candidate deleted"})

@bp.post("/elections/<int:election_id>/eligibility")
@roles_required("admin")
def assign_eligibility(election_id):
    if not db.session.get(Election, election_id): return error("Election not found", 404)
    d = json_body()
    voter_id = d.get("voter_id")
    user = db.session.get(User, voter_id) if voter_id else None
    if not user or user.role != "voter": return error("Valid voter_id is required")
    p = VoterProfile.query.filter_by(user_id=user.id).first()
    if not p or p.verification_status != "approved": return error("Voter must be verified first", 403)
    row = ElectionEligibility.query.filter_by(election_id=election_id, voter_id=user.id).first()
    if row: return error("Eligibility record already exists", 409)
    row = ElectionEligibility(election_id=election_id, voter_id=user.id)
    db.session.add(row); db.session.commit()
    return jsonify({"message": "Voter added to election eligibility"}), 201

@bp.get("/elections/<int:election_id>/participation")
@roles_required("admin")
def participation(election_id):
    total = ElectionEligibility.query.filter_by(election_id=election_id, eligibility_status="eligible").count()
    voted = ElectionEligibility.query.filter_by(election_id=election_id, has_voted=True).count()
    return jsonify({"eligible_voters": total, "votes_cast": voted,
                    "remaining": total-voted, "participation_percent": round(voted/total*100, 2) if total else 0})

@bp.post("/elections/<int:election_id>/publish-results")
@roles_required("admin")
def publish_results(election_id):
    e = db.session.get(Election, election_id)
    if not e: return error("Election not found", 404)
    if e.current_status() != "completed": return error("Election must be closed before publishing", 403)
    e.results_published = True
    audit(current_user(), "results_published", e.title, e.id)
    db.session.commit()
    return jsonify({"message": "Results published"})

@bp.get("/audit-logs")
@roles_required("admin")
def audit_logs():
    from ..models import AuditLog
    rows = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(500).all()
    return jsonify({"audit_logs": [{"id": x.id, "actor_id": x.actor_id, "actor_role": x.actor_role,
        "action": x.action, "description": x.description, "reference_id": x.reference_id,
        "timestamp": x.timestamp.isoformat()} for x in rows]})

@bp.get("/reports")
@roles_required("admin")
def reports():
    return jsonify({"message": "Use /api/results/<election_id> for published result data and /api/admin/reports/<id>.pdf for PDF."})

@bp.get("/reports/<int:election_id>.pdf")
@roles_required("admin")
def report_pdf(election_id):
    from io import BytesIO
    from reportlab.pdfgen import canvas
    from flask import send_file
    from ..services.results_service import result_data
    e = db.session.get(Election, election_id)
    if not e: return error("Election not found", 404)
    payload = result_data(election_id, allow_unpublished=True)
    buff = BytesIO(); pdf = canvas.Canvas(buff)
    pdf.drawString(60, 790, f"Election Report: {e.title}")
    y = 750
    for line in [f"Eligible voters: {payload['eligible_voters']}", f"Votes cast: {payload['votes_cast']}",
                 f"Participation: {payload['participation_percent']}%"] + [f"{x['candidate_name']}: {x['votes']} votes" for x in payload["candidates"]]:
        pdf.drawString(60, y, line[:110]); y -= 25
    pdf.save(); buff.seek(0)
    return send_file(buff, mimetype="application/pdf", as_attachment=True, download_name=f"election-{election_id}-report.pdf")
