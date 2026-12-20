from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash
from .extensions import db

def utcnow():
    return datetime.now(timezone.utc)

class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(30))
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="voter")
    account_status = db.Column(db.String(20), nullable=False, default="active")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def public_dict(self):
        return {"id": self.id, "full_name": self.full_name, "email": self.email,
                "phone": self.phone, "role": self.role, "account_status": self.account_status}

class VoterProfile(db.Model):
    __tablename__ = "voter_profiles"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), unique=True, nullable=False)
    voter_reference = db.Column(db.String(40), unique=True, nullable=False)
    verification_status = db.Column(db.String(20), default="pending", nullable=False)
    verification_details = db.Column(db.Text)
    verified_at = db.Column(db.DateTime(timezone=True))

class Election(db.Model):
    __tablename__ = "elections"
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, default="")
    category = db.Column(db.String(40), default="Community")
    start_time = db.Column(db.DateTime(timezone=True), nullable=False)
    end_time = db.Column(db.DateTime(timezone=True), nullable=False)
    status = db.Column(db.String(30), default="upcoming", nullable=False)
    created_by = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    results_published = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

    def current_status(self):
        now = utcnow()
        start = self.start_time
        end = self.end_time
        if start.tzinfo is None: start = start.replace(tzinfo=timezone.utc)
        if end.tzinfo is None: end = end.replace(tzinfo=timezone.utc)
        if now < start: return "upcoming"
        if now >= end: return "completed"
        return "active"

    def public_dict(self):
        return {"id": self.id, "title": self.title, "description": self.description,
                "category": self.category, "start_time": self.start_time.isoformat(),
                "end_time": self.end_time.isoformat(), "status": self.current_status(),
                "results_published": self.results_published}

class Candidate(db.Model):
    __tablename__ = "candidates"
    id = db.Column(db.Integer, primary_key=True)
    election_id = db.Column(db.Integer, db.ForeignKey("elections.id"), nullable=False, index=True)
    name = db.Column(db.String(120), nullable=False)
    photo = db.Column(db.String(255))
    description = db.Column(db.Text, default="")
    manifesto = db.Column(db.Text, default="")

class ElectionEligibility(db.Model):
    __tablename__ = "election_eligibility"
    __table_args__ = (db.UniqueConstraint("election_id", "voter_id", name="uq_election_voter"),)
    id = db.Column(db.Integer, primary_key=True)
    election_id = db.Column(db.Integer, db.ForeignKey("elections.id"), nullable=False)
    voter_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    eligibility_status = db.Column(db.String(20), default="eligible", nullable=False)
    has_voted = db.Column(db.Boolean, default=False, nullable=False)
    voted_at = db.Column(db.DateTime(timezone=True))

class Ballot(db.Model):
    __tablename__ = "ballots"
    id = db.Column(db.Integer, primary_key=True)
    election_id = db.Column(db.Integer, db.ForeignKey("elections.id"), nullable=False, index=True)
    candidate_id = db.Column(db.Integer, db.ForeignKey("candidates.id"), nullable=False)
    protected_vote_reference = db.Column(db.String(64), unique=True, nullable=False)
    submitted_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    receipt_id = db.Column(db.String(64), unique=True, nullable=False)

class Notification(db.Model):
    __tablename__ = "notifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(180), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

class AuditLog(db.Model):
    __tablename__ = "audit_logs"
    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    actor_role = db.Column(db.String(20))
    action = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text, default="")
    reference_id = db.Column(db.String(100))
    timestamp = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

class OTPVerification(db.Model):
    __tablename__ = "otp_verifications"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    otp_hash = db.Column(db.String(255), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    verified = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

class AdminPasswordResetToken(db.Model):
    __tablename__ = "admin_password_reset_tokens"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    consumed_at = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)


class PasswordResetRateLimit(db.Model):
    __tablename__ = "password_reset_rate_limits"
    key_hash = db.Column(db.String(64), primary_key=True)
    window_started_at = db.Column(db.DateTime(timezone=True), nullable=False, index=True)
    request_count = db.Column(db.Integer, nullable=False)
