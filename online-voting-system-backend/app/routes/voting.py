import secrets
from flask import Blueprint, jsonify
from sqlalchemy.exc import IntegrityError
from ..authz import roles_required, current_user
from ..extensions import db
from ..models import Election, Candidate, ElectionEligibility, Ballot, utcnow
from ..helpers import json_body, error, audit

bp = Blueprint("voting", __name__, url_prefix="/api/voter")


@bp.post("/elections/<int:election_id>/vote")
@roles_required("voter")
def cast_vote(election_id):
    user = current_user()
    data = json_body()
    candidate_id = data.get("candidate_id")
    election = db.session.get(Election, election_id)
    if not election: return error("Election not found", 404)
    if election.current_status() != "active": return error("Election is not currently active", 403)
    eligibility = ElectionEligibility.query.filter_by(
        election_id=election_id, voter_id=user.id
    ).first()
    if not eligibility or eligibility.eligibility_status != "eligible":
        return error("You are not eligible for this election", 403)
    if eligibility.has_voted:
        return error("A vote has already been recorded for this election", 409)
    candidate = db.session.get(Candidate, candidate_id) if candidate_id else None
    if not candidate or candidate.election_id != election_id:
        return error("Select a valid candidate for this election")
    try:
        claimed = ElectionEligibility.query.filter_by(
            election_id=election_id,
            voter_id=user.id,
            eligibility_status="eligible",
            has_voted=False,
        ).update(
            {"has_voted": True, "voted_at": utcnow()},
            synchronize_session=False,
        )
        if claimed != 1:
            db.session.rollback()
            return error("A vote has already been recorded for this election", 409)

        # Keep voter identity separate from the ballot record.
        ballot = Ballot(election_id=election_id, candidate_id=candidate.id,
                        protected_vote_reference=secrets.token_hex(32),
                        receipt_id="RCPT-" + secrets.token_hex(10).upper())
        db.session.add(ballot)
        db.session.commit()
        return jsonify({"message": "Vote submitted successfully", "receipt_id": ballot.receipt_id}), 201
    except IntegrityError:
        db.session.rollback()
        return error("Vote could not be recorded; refresh and try again", 409)
    except Exception:
        db.session.rollback()
        raise
