#!/usr/bin/env python3
"""Back up, inspect, and explicitly import a SQLite database into PostgreSQL."""

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    MetaData,
    UniqueConstraint,
    and_,
    create_engine,
    func,
    select,
    text,
)
from sqlalchemy.exc import SQLAlchemyError


BATCH_SIZE = 500
CORE_DATA_TABLES = {
    "users",
    "elections",
    "candidates",
    "election_eligibility",
    "ballots",
    "audit_logs",
}
CURRENT_APP_TABLES = {
    "users",
    "voter_profiles",
    "elections",
    "candidates",
    "election_eligibility",
    "ballots",
    "notifications",
    "audit_logs",
    "otp_verifications",
    "admin_password_reset_tokens",
    "password_reset_rate_limits",
}
NON_DATA_TABLES = {"alembic_version"}


class MigrationError(Exception):
    pass


def _quote_sqlite_identifier(value):
    return '"' + value.replace('"', '""') + '"'


def _sqlite_uri(path):
    return f"{path.resolve().as_uri()}?mode=ro"


def inspect_sqlite(path):
    connection = sqlite3.connect(_sqlite_uri(path), uri=True)
    try:
        integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
        foreign_key_violations = connection.execute(
            "PRAGMA foreign_key_check"
        ).fetchall()
        names = [
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master "
                "WHERE type = 'table' AND name NOT LIKE 'sqlite_%' "
                "ORDER BY name"
            )
        ]
        tables = {}
        row_counts = {}
        for name in names:
            quoted_name = _quote_sqlite_identifier(name)
            columns = connection.execute(
                f"PRAGMA table_info({quoted_name})"
            ).fetchall()
            foreign_keys = connection.execute(
                f"PRAGMA foreign_key_list({quoted_name})"
            ).fetchall()
            indexes = connection.execute(
                f"PRAGMA index_list({quoted_name})"
            ).fetchall()
            tables[name] = {
                "columns": [
                    {
                        "name": column[1],
                        "type": column[2],
                        "not_null": bool(column[3]),
                        "default": column[4],
                        "primary_key_position": column[5],
                    }
                    for column in columns
                ],
                "foreign_keys": [
                    {
                        "table": foreign_key[2],
                        "from": foreign_key[3],
                        "to": foreign_key[4],
                        "on_update": foreign_key[5],
                        "on_delete": foreign_key[6],
                    }
                    for foreign_key in foreign_keys
                ],
                "indexes": [
                    {
                        "name": index[1],
                        "unique": bool(index[2]),
                        "columns": [
                            item[2]
                            for item in connection.execute(
                                f"PRAGMA index_info({_quote_sqlite_identifier(index[1])})"
                            ).fetchall()
                        ],
                    }
                    for index in indexes
                ],
            }
            row_counts[name] = connection.execute(
                f"SELECT COUNT(*) FROM {quoted_name}"
            ).fetchone()[0]

        return {
            "integrity_check": integrity,
            "foreign_key_violation_count": len(foreign_key_violations),
            "tables": tables,
            "row_counts": row_counts,
        }
    finally:
        connection.close()


def _file_sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        while True:
            chunk = source.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def _normalize_postgresql_url(url):
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def create_verified_backup(source_path, backup_path):
    source_path = Path(source_path).resolve(strict=True)
    backup_path = Path(backup_path).resolve()
    if source_path == backup_path:
        raise MigrationError("The backup path must differ from the source database.")
    if backup_path.exists():
        raise MigrationError("The backup path already exists; refusing to overwrite it.")

    backup_path.parent.mkdir(parents=True, exist_ok=True)
    file_descriptor, temporary_name = tempfile.mkstemp(
        prefix=f".{backup_path.name}.",
        suffix=".tmp",
        dir=backup_path.parent,
    )
    os.close(file_descriptor)
    temporary_path = Path(temporary_name)
    created_backup = False
    try:
        source_connection = sqlite3.connect(_sqlite_uri(source_path), uri=True)
        backup_connection = sqlite3.connect(temporary_path)
        try:
            source_connection.backup(backup_connection)
            backup_connection.commit()
        finally:
            backup_connection.close()
            source_connection.close()

        source_inspection = inspect_sqlite(source_path)
        backup_inspection = inspect_sqlite(temporary_path)
        if source_inspection["integrity_check"] != "ok":
            raise MigrationError("The source SQLite integrity check failed.")
        if backup_inspection["integrity_check"] != "ok":
            raise MigrationError("The backup SQLite integrity check failed.")
        if (
            source_inspection["tables"] != backup_inspection["tables"]
            or source_inspection["row_counts"] != backup_inspection["row_counts"]
        ):
            raise MigrationError(
                "The backup schema or table row counts do not match the source."
            )

        with backup_path.open("xb") as destination, temporary_path.open("rb") as source:
            shutil.copyfileobj(source, destination)
            destination.flush()
            os.fsync(destination.fileno())
        created_backup = True
        verified_backup = inspect_sqlite(backup_path)
        if (
            verified_backup["integrity_check"] != "ok"
            or verified_backup["tables"] != source_inspection["tables"]
            or verified_backup["row_counts"] != source_inspection["row_counts"]
        ):
            raise MigrationError("The copied backup did not pass verification.")

        return {
            "backup_file": backup_path.name,
            "backup_sha256": _file_sha256(backup_path),
            "source_inspection": source_inspection,
        }
    except Exception:
        if created_backup and backup_path.exists():
            backup_path.unlink()
        raise
    finally:
        if temporary_path.exists():
            temporary_path.unlink()


def _copy_schema_and_rows(backup_path, target_connection, require_postgres):
    target_dialect = target_connection.dialect.name
    if require_postgres and target_dialect != "postgresql":
        raise MigrationError("The destination must be PostgreSQL.")

    backup_inspection = inspect_sqlite(backup_path)
    if backup_inspection["integrity_check"] != "ok":
        raise MigrationError("The SQLite backup failed its integrity check.")
    if backup_inspection["foreign_key_violation_count"]:
        raise MigrationError(
            "The SQLite backup contains foreign-key violations; import was stopped."
        )

    source_table_names = [
        name
        for name in backup_inspection["tables"]
        if name not in NON_DATA_TABLES
    ]
    missing_core_tables = CORE_DATA_TABLES.difference(source_table_names)
    if missing_core_tables:
        names = ", ".join(sorted(missing_core_tables))
        raise MigrationError(
            f"The SQLite source is missing required data tables: {names}."
        )

    source_engine = create_engine(f"sqlite:///{Path(backup_path).resolve()}")
    try:
        source_metadata = MetaData()
        source_metadata.reflect(bind=source_engine, only=source_table_names)
        target_metadata = MetaData()
        target_metadata.reflect(bind=target_connection)

        missing_target_tables = CURRENT_APP_TABLES.difference(target_metadata.tables)
        if missing_target_tables:
            names = ", ".join(sorted(missing_target_tables))
            raise MigrationError(
                "Apply the current Alembic migrations to the empty destination first; "
                f"missing tables: {names}."
            )

        target_tables = [
            table
            for name, table in target_metadata.tables.items()
            if name not in NON_DATA_TABLES
        ]
        nonempty_tables = []
        for table in target_tables:
            count = target_connection.execute(
                select(func.count()).select_from(table)
            ).scalar_one()
            if count:
                nonempty_tables.append(table.name)
        if nonempty_tables:
            names = ", ".join(sorted(nonempty_tables))
            raise MigrationError(
                "The destination is not empty; refusing to merge election data into "
                f"existing rows in: {names}."
            )

        source_metadata.create_all(bind=target_connection, checkfirst=True)
        target_metadata.clear()
        target_metadata.reflect(bind=target_connection)

        for source_table in source_metadata.sorted_tables:
            destination_table = target_metadata.tables[source_table.name]
            source_columns = set(source_table.columns.keys())
            destination_columns = set(destination_table.columns.keys())
            source_primary_key = set(source_table.primary_key.columns.keys())
            destination_primary_key = set(destination_table.primary_key.columns.keys())
            missing_destination_columns = source_columns - destination_columns
            missing_source_columns = destination_columns - source_columns
            required_missing_columns = [
                column.name
                for column in destination_table.columns
                if column.name in missing_source_columns
                and not column.nullable
                and column.server_default is None
                and not column.autoincrement
            ]
            if (
                source_primary_key != destination_primary_key
                or missing_destination_columns
                or required_missing_columns
            ):
                details = []
                if source_primary_key != destination_primary_key:
                    details.append("primary-key columns differ")
                if missing_destination_columns:
                    details.append(
                        "source-only columns: "
                        + ", ".join(sorted(missing_destination_columns))
                    )
                if required_missing_columns:
                    details.append(
                        "missing required destination values: "
                        + ", ".join(sorted(required_missing_columns))
                    )
                raise MigrationError(
                    f"Schema mismatch in table {source_table.name}: "
                    + "; ".join(details)
                    + "."
                )
            _validate_table_constraints(source_table, destination_table)

        source_connection = source_engine.connect()
        try:
            for source_table in source_metadata.sorted_tables:
                destination_table = target_metadata.tables[source_table.name]
                result = source_connection.execute(select(source_table))
                while True:
                    batch = result.mappings().fetchmany(BATCH_SIZE)
                    if not batch:
                        break
                    converted_batch = []
                    for row in batch:
                        values = dict(row)
                        for column in destination_table.columns:
                            value = values.get(column.name)
                            if (
                                isinstance(value, datetime)
                                and isinstance(column.type, DateTime)
                                and column.type.timezone
                            ):
                                if value.tzinfo is None:
                                    value = value.replace(tzinfo=timezone.utc)
                                else:
                                    value = value.astimezone(timezone.utc)
                                values[column.name] = value
                        converted_batch.append(values)
                    target_connection.execute(
                        destination_table.insert(),
                        converted_batch,
                    )
        finally:
            source_connection.close()

        if target_dialect == "postgresql":
            _reset_postgresql_sequences(target_connection, target_metadata)

        source_row_counts = {}
        destination_row_counts = {}
        for source_table in source_metadata.sorted_tables:
            source_count = backup_inspection["row_counts"][source_table.name]
            destination_table = target_metadata.tables[source_table.name]
            destination_count = target_connection.execute(
                select(func.count()).select_from(destination_table)
            ).scalar_one()
            source_row_counts[source_table.name] = source_count
            destination_row_counts[source_table.name] = destination_count
            if source_count != destination_count:
                raise MigrationError(
                    f"Row-count verification failed for table {source_table.name}."
                )

        relationship_checks = _verify_foreign_keys(
            target_connection,
            target_metadata,
        )
        if any(check["orphan_count"] for check in relationship_checks):
            raise MigrationError(
                "Destination foreign-key verification found orphaned relationships."
            )

        return {
            "destination_dialect": target_dialect,
            "source_row_counts": source_row_counts,
            "destination_row_counts": destination_row_counts,
            "foreign_key_checks": relationship_checks,
        }
    finally:
        source_engine.dispose()


def _validate_table_constraints(source_table, destination_table):
    source_foreign_keys = _foreign_key_signatures(source_table)
    destination_foreign_keys = _foreign_key_signatures(destination_table)
    if source_foreign_keys - destination_foreign_keys:
        raise MigrationError(
            f"Schema mismatch in table {source_table.name}: "
            "destination would omit source foreign-key constraints."
        )

    source_unique_constraints = _unique_signatures(source_table)
    destination_unique_constraints = _unique_signatures(destination_table)
    if source_unique_constraints - destination_unique_constraints:
        raise MigrationError(
            f"Schema mismatch in table {source_table.name}: "
            "destination would omit source unique constraints or indexes."
        )

    source_indexes = _index_signatures(source_table)
    destination_indexes = _index_signatures(destination_table)
    if source_indexes - destination_indexes:
        raise MigrationError(
            f"Schema mismatch in table {source_table.name}: "
            "destination would omit source indexes."
        )

    source_checks = _check_signatures(source_table)
    destination_checks = _check_signatures(destination_table)
    if source_checks - destination_checks:
        raise MigrationError(
            f"Schema mismatch in table {source_table.name}: "
            "destination would omit source check constraints."
        )

    for source_column in source_table.columns:
        destination_column = destination_table.columns.get(source_column.name)
        if destination_column is None:
            continue
        if (
            source_column.type._type_affinity
            is not destination_column.type._type_affinity
        ):
            raise MigrationError(
                f"Schema mismatch in table {source_table.name}: "
                f"column {source_column.name} has an incompatible type."
            )
        source_length = getattr(source_column.type, "length", None)
        destination_length = getattr(destination_column.type, "length", None)
        if (
            source_length is not None
            and destination_length is not None
            and destination_length < source_length
        ):
            raise MigrationError(
                f"Schema mismatch in table {source_table.name}: "
                f"column {source_column.name} is narrower in the destination."
            )
        if not source_column.nullable and destination_column.nullable:
            raise MigrationError(
                f"Schema mismatch in table {source_table.name}: "
                f"column {source_column.name} would lose its NOT NULL constraint."
            )


def _foreign_key_signatures(table):
    return {
        (
            tuple(element.parent.name for element in constraint.elements),
            constraint.elements[0].column.table.fullname,
            tuple(element.column.name for element in constraint.elements),
        )
        for constraint in table.foreign_key_constraints
        if constraint.elements
    }


def _unique_signatures(table):
    signatures = {
        tuple(column.name for column in constraint.columns)
        for constraint in table.constraints
        if isinstance(constraint, UniqueConstraint)
    }
    signatures.update(
        columns
        for columns, unique in _index_signatures(table)
        if unique
    )
    return signatures


def _index_signatures(table):
    signatures = set()
    for index in table.indexes:
        columns = tuple(getattr(expression, "name", None) for expression in index.expressions)
        if any(column is None for column in columns):
            raise MigrationError(
                f"Schema inspection cannot safely compare expression index "
                f"{index.name} on table {table.name}."
            )
        if (
            index.dialect_options["sqlite"].get("where") is not None
            or index.dialect_options["postgresql"].get("where") is not None
        ):
            raise MigrationError(
                f"Schema inspection cannot safely compare partial index "
                f"{index.name} on table {table.name}."
            )
        signatures.add((columns, bool(index.unique)))
    return signatures


def _check_signatures(table):
    return {
        " ".join(str(constraint.sqltext).lower().split())
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }


def _reset_postgresql_sequences(connection, metadata):
    for table in metadata.sorted_tables:
        primary_key_columns = list(table.primary_key.columns)
        if len(primary_key_columns) != 1:
            continue
        primary_key = primary_key_columns[0]
        if primary_key.name != "id":
            continue

        maximum = connection.execute(
            select(func.max(primary_key)).select_from(table)
        ).scalar_one()
        sequence = connection.execute(
            text("SELECT pg_get_serial_sequence(:table_name, :column_name)"),
            {"table_name": table.name, "column_name": primary_key.name},
        ).scalar_one_or_none()
        if sequence:
            connection.execute(
                text(
                    "SELECT setval(CAST(:sequence_name AS regclass), :value, :is_called)"
                ),
                {
                    "sequence_name": sequence,
                    "value": maximum if maximum is not None else 1,
                    "is_called": maximum is not None,
                },
            )


def _verify_foreign_keys(connection, metadata):
    checks = []
    for table in metadata.sorted_tables:
        for constraint in table.foreign_key_constraints:
            elements = list(constraint.elements)
            if not elements:
                continue
            target_table = metadata.tables[elements[0].column.table.fullname]
            join_conditions = [
                element.parent == target_table.c[element.column.name]
                for element in elements
            ]
            local_values_present = and_(
                *[element.parent.is_not(None) for element in elements]
            )
            orphan_count = connection.execute(
                select(func.count())
                .select_from(table.outerjoin(target_table, and_(*join_conditions)))
                .where(
                    local_values_present,
                    target_table.c[elements[0].column.name].is_(None),
                )
            ).scalar_one()
            checks.append(
                {
                    "table": table.name,
                    "constraint": constraint.name,
                    "orphan_count": orphan_count,
                }
            )
    return checks


def _write_report(path, report):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8") as destination:
        json.dump(report, destination, indent=2, sort_keys=True, default=str)
        destination.write("\n")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, help="Existing SQLite database file")
    parser.add_argument("--backup", required=True, help="New, separate verified backup path")
    parser.add_argument("--report", required=True, help="New JSON verification report path")
    parser.add_argument(
        "--database-url",
        default=os.getenv("DATABASE_URL", ""),
        help="PostgreSQL URL; otherwise DATABASE_URL is read from the environment",
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="Import into an empty PostgreSQL database after creating the verified backup",
    )
    args = parser.parse_args(argv)
    if Path(args.report).exists():
        parser.error("The report path already exists; choose a new path.")
    if Path(args.report).resolve() == Path(args.backup).resolve():
        parser.error("The backup and report paths must differ.")
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_file": Path(args.source).name,
        "migration_executed": False,
    }
    import_committed = False

    try:
        database_url = _normalize_postgresql_url(args.database_url)
        if args.execute and not database_url.startswith("postgresql+psycopg://"):
            raise MigrationError(
                "Use a postgresql+psycopg:// destination URL for an explicit import."
            )
        backup = create_verified_backup(args.source, args.backup)
        report.update(
            {
                "backup_file": backup["backup_file"],
                "backup_sha256": backup["backup_sha256"],
                "source_schema": backup["source_inspection"]["tables"],
                "source_row_counts": backup["source_inspection"]["row_counts"],
                "source_foreign_key_violation_count": backup["source_inspection"][
                    "foreign_key_violation_count"
                ],
            }
        )
        if args.execute:
            engine = create_engine(database_url, pool_pre_ping=True)
            try:
                with engine.begin() as connection:
                    report.update(
                        _copy_schema_and_rows(
                            Path(args.backup).resolve(),
                            connection,
                            require_postgres=True,
                        )
                    )
                import_committed = True
            finally:
                engine.dispose()
            report["migration_executed"] = True
        _write_report(args.report, report)
    except (MigrationError, OSError, sqlite3.Error, SQLAlchemyError) as exc:
        report["error_type"] = type(exc).__name__
        try:
            _write_report(args.report, report)
        except FileExistsError:
            pass
        if import_committed:
            print(
                f"PostgreSQL import committed, but report writing failed "
                f"({type(exc).__name__}); the source database was not modified. "
                "Verify the destination before retrying.",
                file=sys.stderr,
            )
        else:
            print(
                f"SQLite migration preparation failed ({type(exc).__name__}); "
                "the source database was not modified.",
                file=sys.stderr,
            )
        return 1

    if args.execute:
        print("Import committed and verification report written.")
    else:
        print(
            "Verified backup and schema report created; no destination import was performed."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
