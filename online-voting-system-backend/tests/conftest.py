import pytest
from app import create_app
from app.extensions import db
from app.models import User, VoterProfile, Election, Candidate, ElectionEligibility
from datetime import datetime, timedelta, timezone

@pytest.fixture
def app():
    app = create_app({"TESTING": True, "DEBUG": False, "SECRET_KEY": "test-secret",
        "SQLALCHEMY_DATABASE_URI": "sqlite://",
        "FRONTEND_ORIGINS": ["https://admin.example.test", "https://voter.example.test"],
        "INITIAL_ADMIN_SETUP_KEY": "test-initial-admin-key-that-is-at-least-thirty-two-characters",
        "ADMIN_REGISTRATION_ENABLED": False,
        "UPLOAD_FOLDER": "/tmp/ovs-test-uploads",
        "WTF_CSRF_ENABLED": False})
    with app.app_context():
        db.drop_all(); db.create_all()
        admin = User(full_name="Admin", email="admin@test.local", role="admin"); admin.set_password("Password123!")
        voter = User(full_name="Voter", email="voter@test.local", role="voter"); voter.set_password("Password123!")
        db.session.add_all([admin, voter]); db.session.flush()
        db.session.add(VoterProfile(user_id=voter.id, voter_reference="VTR-TEST", verification_status="approved"))
        now = datetime.now(timezone.utc)
        election = Election(title="Test election", category="Community", start_time=now-timedelta(hours=1),
            end_time=now+timedelta(hours=1), created_by=admin.id)
        db.session.add(election); db.session.flush()
        candidate = Candidate(election_id=election.id, name="Candidate A")
        db.session.add(candidate)
        db.session.add(ElectionEligibility(election_id=election.id, voter_id=voter.id))
        db.session.commit()
        app.test_ids = {"voter": voter.id, "election": election.id, "candidate": candidate.id}
        yield app
        db.session.remove(); db.drop_all()

@pytest.fixture
def client(app):
    return app.test_client()
