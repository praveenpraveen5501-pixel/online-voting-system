from app.models import Election

def login(client, email, password="Password123!"):
    return client.post("/api/auth/login", json={"email": email, "password": password})

def test_vote_once(client, app):
    login(client, "voter@test.local")
    ids = app.test_ids
    response = client.post(f"/api/voter/elections/{ids['election']}/vote", json={"candidate_id": ids["candidate"]})
    assert response.status_code == 201
    again = client.post(f"/api/voter/elections/{ids['election']}/vote", json={"candidate_id": ids["candidate"]})
    assert again.status_code == 409


def test_concurrent_vote_requests_record_only_one_ballot(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from sqlalchemy import event
    from app import create_app
    from app.extensions import db
    from app.models import User, Election, Candidate, ElectionEligibility, Ballot
    from datetime import datetime, timedelta, timezone

    app = create_app({
        "TESTING": True,
        "DEBUG": False,
        "SECRET_KEY": "test-secret",
        "SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path / 'concurrent-votes.sqlite'}",
        "FRONTEND_ORIGINS": ["https://admin.example.test", "https://voter.example.test"],
    })
    with app.app_context():
        db.create_all()
        admin = User(full_name="Admin", email="admin@test.local", role="admin")
        admin.set_password("Password123!")
        voter = User(full_name="Voter", email="voter@test.local", role="voter")
        voter.set_password("Password123!")
        db.session.add_all([admin, voter])
        db.session.flush()
        now = datetime.now(timezone.utc)
        election = Election(
            title="Concurrent vote test",
            category="Community",
            start_time=now - timedelta(minutes=1),
            end_time=now + timedelta(minutes=30),
            created_by=admin.id,
        )
        db.session.add(election)
        db.session.flush()
        candidate = Candidate(election_id=election.id, name="Candidate A")
        db.session.add_all([
            candidate,
            ElectionEligibility(election_id=election.id, voter_id=voter.id),
        ])
        db.session.commit()
        election_id = election.id
        candidate_id = candidate.id
        engine = db.engine

    eligibility_reads = Barrier(2)

    def wait_after_eligibility_read(conn, cursor, statement, parameters, context, executemany):
        if (
            statement.lstrip().upper().startswith("SELECT")
            and "ELECTION_ELIGIBILITY" in statement.upper()
        ):
            eligibility_reads.wait(timeout=10)

    event.listen(engine, "after_cursor_execute", wait_after_eligibility_read)

    clients = [app.test_client(), app.test_client()]
    for test_client in clients:
        assert login(test_client, "voter@test.local").status_code == 200

    try:
        with ThreadPoolExecutor(max_workers=2) as executor:
            responses = list(executor.map(
                lambda test_client: test_client.post(
                    f"/api/voter/elections/{election_id}/vote",
                    json={"candidate_id": candidate_id},
                ),
                clients,
            ))
    finally:
        event.remove(engine, "after_cursor_execute", wait_after_eligibility_read)

    assert sorted(response.status_code for response in responses) == [201, 409]
    with app.app_context():
        assert Ballot.query.filter_by(election_id=election_id).count() == 1
        eligibility = ElectionEligibility.query.filter_by(
            election_id=election_id
        ).one()
        assert eligibility.has_voted is True
        db.session.remove()
        db.drop_all()
        engine.dispose()


def test_future_admin_election_is_returned_by_voter_api(client, app):
    from datetime import datetime, timedelta, timezone

    start = datetime.now(timezone.utc).replace(microsecond=0) + timedelta(days=2)
    end = start + timedelta(hours=2)
    payload = {
        "title": "Future voter API test",
        "description": "Temporary election created in the isolated test database.",
        "category": "Community",
        "start_time": start.isoformat().replace("+00:00", "Z"),
        "end_time": end.isoformat().replace("+00:00", "Z"),
    }

    login(client, "admin@test.local")
    created = client.post("/api/admin/elections", json=payload)
    assert created.status_code == 201
    election_id = created.json["id"]
    assert created.json["status"] == "upcoming"
    assert any(
        election["id"] == election_id
        for election in client.get("/api/admin/elections").json["elections"]
    )

    client.post("/api/auth/logout")
    login(client, "voter@test.local")
    voter_elections = client.get("/api/voter/elections").json["elections"]
    returned_election = next(e for e in voter_elections if e["id"] == election_id)
    assert returned_election["status"] == "upcoming"
    assert client.get(
        f"/api/voter/elections/{election_id}/voting-status"
    ).json["eligible"] is False

    client.post("/api/auth/logout")
    login(client, "admin@test.local")
    assigned = client.post(
        f"/api/admin/elections/{election_id}/eligibility",
        json={"voter_id": app.test_ids["voter"]},
    )
    assert assigned.status_code == 201

    client.post("/api/auth/logout")
    login(client, "voter@test.local")
    assert client.get(
        f"/api/voter/elections/{election_id}/voting-status"
    ).json["eligible"] is True


def test_admin_endpoint_requires_admin(client):
    login(client, "voter@test.local")
    assert client.get("/api/admin/dashboard").status_code == 403

def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json == {
        "status": "ok",
        "database": "ok",
        "service": "online-voting-system-backend",
    }


def test_health_reports_database_unavailable_and_recovers(client, app):
    from sqlalchemy import event
    from sqlalchemy.exc import OperationalError
    from app.extensions import db

    with app.app_context():
        engine = db.engine

    def fail_health_probe(conn, cursor, statement, parameters, context, executemany):
        if statement.strip().upper() == "SELECT 1":
            raise OperationalError(statement, parameters, RuntimeError("simulated outage"))

    event.listen(engine, "before_cursor_execute", fail_health_probe)
    try:
        response = client.get("/api/health")
    finally:
        event.remove(engine, "before_cursor_execute", fail_health_probe)

    assert response.status_code == 503
    assert response.json["status"] == "unavailable"
    assert response.json["database"] == "unavailable"
    assert client.get("/api/health").status_code == 200


def test_results_are_hidden_until_admin_publishes_after_voting(client, app):
    from datetime import datetime, timedelta, timezone
    from app.extensions import db
    from app.models import Election

    election_id = app.test_ids["election"]
    results_url = f"/api/results/{election_id}"
    assert client.get(results_url).status_code == 404

    login(client, "voter@test.local")
    vote = client.post(
        f"/api/voter/elections/{election_id}/vote",
        json={"candidate_id": app.test_ids["candidate"]},
    )
    assert vote.status_code == 201
    assert client.get(results_url).status_code == 404
    assert client.post(
        f"/api/admin/elections/{election_id}/publish-results"
    ).status_code == 403

    client.post("/api/auth/logout")
    login(client, "admin@test.local")
    with app.app_context():
        election = db.session.get(Election, election_id)
        election.end_time = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.session.commit()

    published = client.post(
        f"/api/admin/elections/{election_id}/publish-results"
    )
    assert published.status_code == 200
    result = client.get(results_url)
    assert result.status_code == 200
    assert result.json["votes_cast"] == 1
    assert result.json["candidates"] == [{
        "candidate_id": app.test_ids["candidate"],
        "candidate_name": "Candidate A",
        "votes": 1,
        "percentage": 100.0,
    }]
    assert "voter_id" not in result.json
    assert "email" not in result.json


def test_initial_admin_setup_flow(client, app):
    from app.extensions import db
    from app.models import User

    voter_count = User.query.filter_by(role="voter").count()
    election_count = Election.query.count()

    # Remove seeded admin so initial setup is allowed
    with app.app_context():
        User.query.filter_by(role="admin").delete()
        db.session.commit()

    status_before = client.get("/api/auth/admin-setup-status")
    assert status_before.status_code == 200
    assert status_before.json == {
        "admin_exists": False,
        "setup_allowed": True,
        "setup_key_configured": True,
        "registration_allowed": False,
    }

    invalid_key_res = client.post(
        "/api/auth/admin-setup",
        json={
            "setup_key": "wrong-key",
            "full_name": "First Admin",
            "email": "firstadmin@test.local",
            "password": "AdminPassword123!",
            "confirm_password": "AdminPassword123!",
        },
    )
    assert invalid_key_res.status_code == 403

    # Mismatched password rejected
    bad_res = client.post(
        "/api/auth/admin-setup",
        json={
            "setup_key": "test-initial-admin-key-that-is-at-least-thirty-two-characters",
            "full_name": "First Admin",
            "email": "firstadmin@test.local",
            "password": "AdminPassword123!",
            "confirm_password": "DifferentPassword!",
        },
    )
    assert bad_res.status_code == 400

    # First admin created successfully
    create_res = client.post(
        "/api/auth/admin-setup",
        json={
            "setup_key": "test-initial-admin-key-that-is-at-least-thirty-two-characters",
            "full_name": "First Admin",
            "email": "firstadmin@test.local",
            "password": "AdminPassword123!",
            "confirm_password": "AdminPassword123!",
        },
    )
    assert create_res.status_code == 201
    assert create_res.json["user"]["role"] == "admin"
    assert User.query.filter_by(role="voter").count() == voter_count
    assert Election.query.count() == election_count

    # Setup is now permanently closed
    status_after = client.get("/api/auth/admin-setup-status")
    assert status_after.status_code == 200
    assert status_after.json == {
        "admin_exists": True,
        "setup_allowed": False,
        "setup_key_configured": True,
        "registration_allowed": False,
    }

    second_res = client.post(
        "/api/auth/admin-setup",
        json={
            "setup_key": "test-initial-admin-key-that-is-at-least-thirty-two-characters",
            "full_name": "Second Admin",
            "email": "secondadmin@test.local",
            "password": "AdminPassword123!",
            "confirm_password": "AdminPassword123!",
        },
    )
    assert second_res.status_code == 403

    # Unauthenticated admin route blocked
    assert client.get("/api/admin/dashboard").status_code == 401

    # Initial admin can log in and access admin dashboard
    login_res = login(client, "firstadmin@test.local", "AdminPassword123!")
    assert login_res.status_code == 200
    assert login_res.json["user"]["role"] == "admin"
    assert client.get("/api/admin/dashboard").status_code == 200

    logout_res = client.post("/api/auth/logout")
    assert logout_res.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/admin/dashboard").status_code == 401


def test_public_register_never_grants_admin_role(client):
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": "Sneaky Voter",
            "email": "sneaky@test.local",
            "password": "VoterPassword123!",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    assert res.json["user"]["role"] == "voter"


def test_initial_admin_setup_requires_a_configured_private_key(app, client):
    from app.extensions import db
    from app.models import User

    User.query.filter_by(role="admin").delete()
    db.session.commit()
    app.config["INITIAL_ADMIN_SETUP_KEY"] = ""
    status = client.get("/api/auth/admin-setup-status")
    assert status.status_code == 200
    assert status.json["setup_allowed"] is True
    assert status.json["setup_key_configured"] is False

    response = client.post(
        "/api/auth/admin-setup",
        json={
            "setup_key": "any-key",
            "full_name": "First Admin",
            "email": "firstadmin@test.local",
            "password": "FirstAdminPassword123!",
            "confirm_password": "FirstAdminPassword123!",
        },
    )
    assert response.status_code == 403


def test_local_admin_registration_multiple_accounts_and_password_recovery(app, client):
    from app.models import User

    app.config["DEBUG"] = True
    app.config["ADMIN_REGISTRATION_ENABLED"] = True
    status = client.get("/api/auth/admin-setup-status")
    assert status.json["registration_allowed"] is True

    registration = {
        "full_name": "New Admin",
        "email": "new-admin@test.local",
        "password": "NewAdminPassword456!",
        "confirm_password": "NewAdminPassword456!",
    }
    created = client.post("/api/auth/admin-register", json=registration)
    assert created.status_code == 201
    assert created.json["user"]["role"] == "admin"
    user = User.query.filter_by(email="new-admin@test.local").one()
    assert user.password_hash != registration["password"]
    assert user.check_password(registration["password"])

    duplicate = client.post("/api/auth/admin-register", json=registration)
    assert duplicate.status_code == 409

    second_registration = {
        **registration,
        "full_name": "Another Admin",
        "email": "another-admin@test.local",
    }
    second_created = client.post("/api/auth/admin-register", json=second_registration)
    assert second_created.status_code == 201
    assert second_created.json["user"]["role"] == "admin"

    login_res = login(client, registration["email"], registration["password"])
    assert login_res.status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 200
    assert client.post("/api/auth/logout").status_code == 200

    reset_requested = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": registration["email"]},
    )
    assert reset_requested.status_code == 200
    reset = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": reset_requested.json["reset_token"],
            "password": "RecoveredAdminPassword789!",
            "confirm_password": "RecoveredAdminPassword789!",
        },
    )
    assert reset.status_code == 200
    recovered_login = login(client, registration["email"], "RecoveredAdminPassword789!")
    assert recovered_login.status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 200
    assert User.query.filter_by(role="admin").count() == 3


def test_admin_registration_is_local_only_and_requires_explicit_flag(app, client):
    from app.models import User

    payload = {
        "full_name": "Blocked Admin",
        "email": "blocked-admin@test.local",
        "password": "BlockedAdminPassword456!",
        "confirm_password": "BlockedAdminPassword456!",
    }

    app.config["DEBUG"] = True
    disabled = client.post("/api/auth/admin-register", json=payload)
    assert disabled.status_code == 403

    app.config["ADMIN_REGISTRATION_ENABLED"] = True
    app.config["DEBUG"] = False
    production = client.post("/api/auth/admin-register", json=payload)
    assert production.status_code == 403

    app.config["DEBUG"] = True
    remote = client.post(
        "/api/auth/admin-register",
        json=payload,
        environ_base={"REMOTE_ADDR": "198.51.100.10"},
    )
    assert remote.status_code == 403
    assert not User.query.filter_by(email=payload["email"]).first()


def test_authenticated_admin_can_create_another_admin(client):
    login(client, "admin@test.local")
    payload = {
        "full_name": "Second Admin",
        "email": "second-admin@test.local",
        "password": "AnotherAdminPassword456!",
        "confirm_password": "AnotherAdminPassword456!",
    }

    created = client.post("/api/admin/administrators", json=payload)
    assert created.status_code == 201
    assert created.json["user"]["role"] == "admin"

    duplicate = client.post("/api/admin/administrators", json=payload)
    assert duplicate.status_code == 409

    weak_password = client.post(
        "/api/admin/administrators",
        json={**payload, "email": "weak-admin@test.local", "password": "short"},
    )
    assert weak_password.status_code == 400


def test_unauthenticated_user_cannot_create_administrator(client):
    response = client.post(
        "/api/admin/administrators",
        json={
            "full_name": "Unauthorized Admin",
            "email": "unauthorized@test.local",
            "password": "LongEnoughPassword456!",
            "confirm_password": "LongEnoughPassword456!",
        },
    )
    assert response.status_code == 401


def test_local_admin_password_reset_preserves_existing_data(app, client):
    from app.models import User

    runner = app.test_cli_runner()
    app.config["DEBUG"] = True
    reset = runner.invoke(
        args=["admin-reset-password", "--email", "admin@test.local"],
        input="NewAdminPassword456!\nNewAdminPassword456!\n",
    )

    assert reset.exit_code == 0, reset.output
    assert "Administrator password updated." in reset.output
    admin = User.query.filter_by(email="admin@test.local").one()
    assert admin.check_password("NewAdminPassword456!")
    assert User.query.filter_by(role="voter").count() == 1
    assert Election.query.count() == 1

    login_res = login(client, "admin@test.local", "NewAdminPassword456!")
    assert login_res.status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 200


def test_local_admin_password_reset_is_disabled_outside_debug(app):
    runner = app.test_cli_runner()
    reset = runner.invoke(
        args=["admin-reset-password", "--email", "admin@test.local"],
        input="NewAdminPassword456!\nNewAdminPassword456!\n",
    )

    assert reset.exit_code != 0
    assert "only with FLASK_DEBUG=true and a SQLite database" in reset.output


def test_admin_reset_token_workflow_is_local_hashed_expiring_and_single_use(app, client):
    import hashlib
    from datetime import datetime, timedelta, timezone
    from app.models import AdminPasswordResetToken, User

    app.config["DEBUG"] = True
    request_res = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
    )
    assert request_res.status_code == 200
    assert "no email was sent" in request_res.json["message"]
    assert request_res.headers["Cache-Control"] == "no-store"
    token = request_res.json["reset_token"]

    reset_record = AdminPasswordResetToken.query.one()
    assert reset_record.token_hash == hashlib.sha256(token.encode()).hexdigest()
    assert reset_record.token_hash != token
    assert reset_record.expires_at > datetime.now(timezone.utc).replace(tzinfo=None)

    mismatch_res = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": token,
            "password": "BrandNewAdminPassword456!",
            "confirm_password": "DifferentPassword456!",
        },
    )
    assert mismatch_res.status_code == 400

    reset_res = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": token,
            "password": "BrandNewAdminPassword456!",
            "confirm_password": "BrandNewAdminPassword456!",
        },
    )
    assert reset_res.status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 401

    reused_res = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": token,
            "password": "AnotherAdminPassword789!",
            "confirm_password": "AnotherAdminPassword789!",
        },
    )
    assert reused_res.status_code == 400

    login_res = login(client, "admin@test.local", "BrandNewAdminPassword456!")
    assert login_res.status_code == 200
    assert client.get("/api/admin/dashboard").status_code == 200
    assert User.query.filter_by(role="voter").count() == 1
    assert Election.query.count() == 1


def test_admin_reset_token_is_not_available_from_a_non_loopback_client(app, client):
    app.config["DEBUG"] = True
    response = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
        environ_base={"REMOTE_ADDR": "192.0.2.10"},
    )
    assert response.status_code == 503
    assert "reset_token" not in response.json


def test_admin_password_reset_is_not_available_without_local_mail_delivery(client):
    response = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
    )
    assert response.status_code == 503
    assert "email delivery is not configured" in response.json["error"]
    assert "reset_token" not in response.json


def test_new_local_reset_request_invalidates_prior_token(app, client):
    app.config["DEBUG"] = True
    first_request = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
    )
    second_request = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
    )
    assert first_request.status_code == 200
    assert second_request.status_code == 200

    old_token_res = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": first_request.json["reset_token"],
            "password": "FirstResetPassword456!",
            "confirm_password": "FirstResetPassword456!",
        },
    )
    assert old_token_res.status_code == 400


def test_expired_admin_reset_token_is_rejected(app, client):
    from datetime import datetime, timedelta, timezone
    from app.models import AdminPasswordResetToken

    app.config["DEBUG"] = True
    request_res = client.post(
        "/api/auth/admin/request-password-reset",
        json={"email": "admin@test.local"},
    )
    assert request_res.status_code == 200
    reset_record = AdminPasswordResetToken.query.one()
    reset_record.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    from app.extensions import db
    db.session.commit()

    response = client.post(
        "/api/auth/admin/reset-password",
        json={
            "token": request_res.json["reset_token"],
            "password": "BrandNewAdminPassword456!",
            "confirm_password": "BrandNewAdminPassword456!",
        },
    )
    assert response.status_code == 400
    assert "expired" in response.json["error"]


def test_admin_can_change_password_with_current_password(client):
    login(client, "admin@test.local")
    response = client.post(
        "/api/admin/change-password",
        json={
            "current_password": "Password123!",
            "new_password": "ChangedAdminPassword456!",
            "confirm_password": "ChangedAdminPassword456!",
        },
    )
    assert response.status_code == 200

    assert login(client, "admin@test.local", "ChangedAdminPassword456!").status_code == 200

