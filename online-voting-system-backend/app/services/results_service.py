from ..extensions import db
from ..models import Election, Candidate, Ballot, ElectionEligibility

def result_data(election_id, allow_unpublished=False):
    e = db.session.get(Election, election_id)
    if not e: return None
    if not e.results_published and not allow_unpublished: return None
    total_eligible = ElectionEligibility.query.filter_by(election_id=e.id, eligibility_status="eligible").count()
    votes_cast = Ballot.query.filter_by(election_id=e.id).count()
    rows = []
    for c in Candidate.query.filter_by(election_id=e.id).all():
        count = Ballot.query.filter_by(election_id=e.id, candidate_id=c.id).count()
        rows.append({"candidate_id": c.id, "candidate_name": c.name, "votes": count,
                     "percentage": round(count / votes_cast * 100, 2) if votes_cast else 0})
    highest = max((r["votes"] for r in rows), default=0)
    winners = [r["candidate_name"] for r in rows if r["votes"] == highest and highest > 0]
    return {"election_id": e.id, "title": e.title, "eligible_voters": total_eligible,
            "votes_cast": votes_cast, "remaining": max(total_eligible-votes_cast, 0),
            "participation_percent": round(votes_cast/total_eligible*100, 2) if total_eligible else 0,
            "candidates": rows, "winner": winners[0] if len(winners)==1 else None,
            "is_tie": len(winners)>1}
