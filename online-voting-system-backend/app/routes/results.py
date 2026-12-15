from flask import Blueprint, jsonify
from ..services.results_service import result_data
from ..helpers import error

bp = Blueprint("results", __name__, url_prefix="/api/results")

@bp.get("/<int:election_id>")
def results(election_id):
    payload = result_data(election_id)
    if payload is None: return error("Results are not available", 404)
    return jsonify(payload)
