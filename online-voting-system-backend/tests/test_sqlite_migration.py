import json
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import (
    Column,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    UniqueConstraint,
    create_engine,
    select,
)

from app.extensions import db
from app.models import (
    AuditLog,
    Ballot,
    Candidate,
    Election,
    ElectionEligibility,
    User,
    VoterProfile,
)
from scripts.migrate_sqlite_to_postgres import (
    MigrationError,
    _copy_schema_and_rows,
    _validate_table_constraints,
    create_verified_backup,
    main,
)


def create_source_database(path):
    engine = create_engine(f"sqlite:///{path.as_posix()}")
    db.metadata.create_all(engine)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    with engine.begin() as connection:
        connection.execute(
            User.__table__.insert(),
            [
                {
                    "id": 11,
                    "full_name": "Migration Test Admin",
                    "email": "migration-admin@test.local",
                    "password_hash": "hashed-password",
                    "role": "admin",
                    "account_status": "active",
                    "created_at": now,
                },
                {
                    "id": 24,
                    "full_name": "Migration Test Voter",
                    "email": "migration-voter@test.local",
                    "password_hash": "hashed-password",
                    "role": "voter",
                    "account_status": "active",
                    "created_at": now,
                },
            ],
        )
        connection.execute(
            VoterProfile.__table__.insert(),
            {
                "id": 31,
                "user_id": 24,
                "voter_reference": "VTR-MIGRATION-TEST",
                "verification_status": "approved",
            },
        )
        connection.execute(
            Election.__table__.insert(),
            {
                "id": 42,
                "title": "Migration test election",
                "category": "College",
                "start_time": now - timedelta(minutes=5),
                "end_time": now + timedelta(minutes=30),
                "created_by": 11,
                "results_published": False,
                "created_at": now,
            },
        )
        connection.execute(
            Candidate.__table__.insert(),
            {
                "id": 53,
                "election_id": 42,
                "name": "Migration candidate",
            },
        )
        connection.execute(
            ElectionEligibility.__table__.insert(),
            {
                "id": 64,
                "election_id": 42,
                "voter_id": 24,
                "eligibility_status": "eligible",
                "has_voted": True,
                "voted_at": now,
            },
        )
        connection.execute(
            Ballot.__table__.insert(),
            {
                "id": 75,
                "election_id": 42,
                "candidate_id": 53,
                "protected_vote_reference": "a" * 64,
                "receipt_id": "RCPT-MIGRATION-TEST",
                "submitted_at": now,
            },
        )
        connection.execute(
            AuditLog.__table__.insert(),
            {
                "id": 86,
                "actor_id": 11,
                "actor_role": "admin",
                "action": "migration_test",
                "description": "Fixture record",
                "reference_id": "42",
                "timestamp": now,
            },
        )
    engine.dispose()


def test_verified_backup_is_separate_and_refuses_overwrite(tmp_path):
    source = tmp_path / "source.sqlite"
    backup = tmp_path / "verified-backup.sqlite"
    create_source_database(source)

    verification = create_verified_backup(source, backup)

    assert source.exists()
    assert backup.exists()
    assert len(verification["backup_sha256"]) == 64
    assert verification["source_inspection"]["integrity_check"] == "ok"
    assert verification["source_inspection"]["foreign_key_violation_count"] == 0
    assert verification["source_inspection"]["row_counts"]["ballots"] == 1
    with pytest.raises(MigrationError, match="already exists"):
        create_verified_backup(source, backup)


def test_import_preserves_ids_and_relationships_in_isolated_sqlite_target(tmp_path):
    source = tmp_path / "source.sqlite"
    backup = tmp_path / "verified-backup.sqlite"
    target = tmp_path / "isolated-target.sqlite"
    create_source_database(source)
    create_verified_backup(source, backup)

    target_engine = create_engine(f"sqlite:///{target.as_posix()}")
    db.metadata.create_all(target_engine)
    try:
        with target_engine.begin() as connection:
            report = _copy_schema_and_rows(
                backup,
                connection,
                require_postgres=False,
            )

        assert report["source_row_counts"] == report["destination_row_counts"]
        assert all(
            relationship["orphan_count"] == 0
            for relationship in report["foreign_key_checks"]
        )
        with target_engine.connect() as connection:
            target_metadata = MetaData()
            target_metadata.reflect(bind=connection)
            assert connection.execute(
                select(target_metadata.tables["users"].c.id).order_by(
                    target_metadata.tables["users"].c.id
                )
            ).scalars().all() == [11, 24]
            assert connection.execute(
                select(target_metadata.tables["elections"].c.id)
            ).scalar_one() == 42
            assert connection.execute(
                select(target_metadata.tables["ballots"].c.id)
            ).scalar_one() == 75
    finally:
        target_engine.dispose()


def test_import_refuses_a_nonempty_destination_without_merging(tmp_path):
    source = tmp_path / "source.sqlite"
    backup = tmp_path / "verified-backup.sqlite"
    target = tmp_path / "isolated-target.sqlite"
    create_source_database(source)
    create_verified_backup(source, backup)

    target_engine = create_engine(f"sqlite:///{target.as_posix()}")
    db.metadata.create_all(target_engine)
    try:
        with target_engine.begin() as connection:
            connection.execute(
                User.__table__.insert(),
                {
                    "id": 1,
                    "full_name": "Existing target row",
                    "email": "existing@test.local",
                    "password_hash": "hashed-password",
                    "role": "admin",
                    "account_status": "active",
                },
            )
        with pytest.raises(MigrationError, match="destination is not empty"):
            with target_engine.begin() as connection:
                _copy_schema_and_rows(
                    backup,
                    connection,
                    require_postgres=False,
                )
        with target_engine.connect() as connection:
            assert connection.execute(
                select(db.metadata.tables["users"].c.id)
            ).scalars().all() == [1]
    finally:
        target_engine.dispose()


def test_schema_validation_rejects_lost_unique_constraints():
    source_metadata = MetaData()
    destination_metadata = MetaData()
    source_table = Table(
        "users",
        source_metadata,
        Column("id", Integer, primary_key=True),
        Column("email", String(255), nullable=False),
        UniqueConstraint("email"),
    )
    destination_table = Table(
        "users",
        destination_metadata,
        Column("id", Integer, primary_key=True),
        Column("email", String(255), nullable=False),
    )

    with pytest.raises(MigrationError, match="unique constraints"):
        _validate_table_constraints(source_table, destination_table)


def test_schema_validation_rejects_lost_foreign_keys():
    source_metadata = MetaData()
    destination_metadata = MetaData()
    Table("users", source_metadata, Column("id", Integer, primary_key=True))
    Table("users", destination_metadata, Column("id", Integer, primary_key=True))
    source_table = Table(
        "voter_profiles",
        source_metadata,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer, ForeignKey("users.id"), nullable=False),
    )
    destination_table = Table(
        "voter_profiles",
        destination_metadata,
        Column("id", Integer, primary_key=True),
        Column("user_id", Integer, nullable=False),
    )

    with pytest.raises(MigrationError, match="foreign-key constraints"):
        _validate_table_constraints(source_table, destination_table)


def test_cli_creates_a_report_and_backup_without_importing(tmp_path, capsys):
    source = tmp_path / "source.sqlite"
    backup = tmp_path / "verified-backup.sqlite"
    report_path = tmp_path / "migration-report.json"
    create_source_database(source)

    exit_code = main(
        [
            "--source",
            str(source),
            "--backup",
            str(backup),
            "--report",
            str(report_path),
        ]
    )

    report = json.loads(report_path.read_text(encoding="utf-8"))
    assert exit_code == 0
    assert backup.exists()
    assert report["migration_executed"] is False
    assert report["source_row_counts"]["users"] == 2
    assert "no destination import was performed" in capsys.readouterr().out


def test_cli_rejects_backup_and_report_path_collision(tmp_path):
    source = tmp_path / "source.sqlite"
    collision = tmp_path / "backup-and-report.sqlite"
    create_source_database(source)

    with pytest.raises(SystemExit) as error:
        main(
            [
                "--source",
                str(source),
                "--backup",
                str(collision),
                "--report",
                str(collision),
            ]
        )

    assert error.value.code == 2
    assert not collision.exists()
