import os
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
from app import create_app
from app.extensions import db
from app.models import User, VoterProfile, Election, Candidate, ElectionEligibility

load_dotenv()
app = create_app()

with app.app_context():
    if User.query.filter_by(role="admin").first():
        print("Seed data already exists; no changes made.")
    else:
        admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
        admin_password = os.getenv("ADMIN_PASSWORD", "")
        if not admin_email or not admin_password:
            raise SystemExit("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before creating demo seed data.")
        auditor_email = os.getenv("AUDITOR_EMAIL", "auditor@example.com").strip().lower()
        auditor_password = os.getenv("AUDITOR_PASSWORD", "")
        demo_voter_password = os.getenv("DEMO_VOTER_PASSWORD", "")
        if not auditor_email or not auditor_password or not demo_voter_password:
            raise SystemExit(
                "Set AUDITOR_EMAIL, AUDITOR_PASSWORD and DEMO_VOTER_PASSWORD in .env "
                "before creating demo seed data."
            )
        admin = User(full_name="Demo Administrator", email=admin_email, role="admin")
        admin.set_password(admin_password)
        auditor = User(full_name="Demo Auditor", email=auditor_email, role="auditor")
        auditor.set_password(auditor_password)
        db.session.add_all([admin, auditor]); db.session.flush()
        voters = []
        for i in range(1, 6):
            u = User(full_name=f"Demo Voter {i}", email=f"voter{i}@example.com", role="voter")
            u.set_password(demo_voter_password)
            db.session.add(u); db.session.flush()
            db.session.add(VoterProfile(user_id=u.id, voter_reference=f"DEMO-VTR-{i:03d}", verification_status="approved"))
            voters.append(u)
        now = datetime.now(timezone.utc)
        election = Election(title="Demo Community Election", description="Sample election for local testing",
            category="Community", start_time=now-timedelta(hours=1), end_time=now+timedelta(days=2),
            status="active", created_by=admin.id)
        past = Election(title="Completed Sample Election", description="Sample completed election",
            category="College", start_time=now-timedelta(days=3), end_time=now-timedelta(days=2),
            status="completed", created_by=admin.id)
        db.session.add_all([election, past]); db.session.flush()
        for e in (election, past):
            for j in range(1, 4):
                db.session.add(Candidate(election_id=e.id, name=f"Candidate {j}", description=f"Sample candidate {j}", manifesto="A sample manifesto."))
            for voter in voters:
                db.session.add(ElectionEligibility(election_id=e.id, voter_id=voter.id))
        db.session.commit()
        print("Seed data created.")
        print("Admin:", admin.email)
        print("Auditor:", auditor.email)
        print("Demo voter password: see DEMO_VOTER_PASSWORD in .env")
