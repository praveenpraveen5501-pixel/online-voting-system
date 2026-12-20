# Online Voting System – Backend

A Flask educational prototype for small community, college, club and department elections. SQLite is used for local development; PostgreSQL is supported for deployment. It implements voter/admin/auditor roles, eligibility, candidate management, ballot submission, result publication, audit logs and reporting.

> **Important limitation:** This is a learning prototype, not a secure or certified election system. Remote voting has serious identity, coercion, device-compromise and secrecy risks. The eligibility record and ballot are stored in separate tables without a direct voter foreign key, but this alone does **not** provide cryptographic anonymity, unlinkability, tamper-proofing or end-to-end verifiability. Do not use for public/statutory elections or high-stakes elections.

## Requirements
- Python 3.11 or newer
- Windows PowerShell, macOS or Linux

## Windows setup
```powershell
cd online-voting-system-backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```
Edit `.env` and set a unique `SECRET_KEY`, `FRONTEND_ORIGINS`, and a one-time `INITIAL_ADMIN_SETUP_KEY`. Generate the setup key with `python -c "import secrets; print(secrets.token_urlsafe(32))"` and keep it private. Local SQLite databases are created automatically in the Flask instance folder when `AUTO_CREATE_DB=true`.

## Production database and migrations

For PostgreSQL, set `APP_ENV=production`, provide `SECRET_KEY` and the provider's `DATABASE_URL` through the service environment, and set `AUTO_CREATE_DB=false`. PostgreSQL URLs using `postgres://` or `postgresql://` are normalized to the installed Psycopg 3 SQLAlchemy driver. Production startup rejects SQLite, debug mode, automatic table creation, placeholder/short secret keys, and missing, duplicate, wildcard, or non-HTTPS frontend origins. Set `FRONTEND_ORIGINS` to exactly the two deployed HTTPS origins, with no trailing slash.

Production sessions use `HttpOnly`, `Secure`, `SameSite=None` cookies for cross-origin portal requests. Unsafe API requests require an `X-CSRF-Token`; the frontend obtains a session-bound token from `GET /api/auth/csrf` before sending them. Production always enables CSRF and secure cookies. Never put secrets in frontend `VITE_` variables.

Apply schema migrations as a release/pre-deploy step:

```sh
flask --app run db upgrade
```

The initial migration creates the schema for a new empty database. It cannot be downgraded because doing so would delete voting records. Do not run `db upgrade` against the existing SQLite database. For an already populated SQLite deployment, first make and verify a separate backup, then use the migration/import procedure below. The original SQLite file is never modified by the import tool.

### SQLite backup and PostgreSQL import

`scripts/migrate_sqlite_to_postgres.py` first creates a separate SQLite backup through SQLite's backup API, verifies its integrity, schema, and row counts, and writes a JSON report containing schema/constraint metadata and counts (not row contents). With no `--execute`, it performs no destination import. When explicitly enabled, it requires an empty, migrated PostgreSQL database; the import is transactional, preserves primary-key values, checks source/destination row counts and foreign-key relationships, and aborts on schema mismatch or a nonempty destination. Extra legacy tables are copied from reflected source schemas. Unknown or incompatible columns stop the import for manual review.

Example PowerShell backup/report-only rehearsal (choose new paths that do not already exist):

```powershell
$source = (Resolve-Path .\instance\online_voting.db).Path
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$backup = Join-Path $env:USERPROFILE "ovs-backups\online_voting-$stamp.sqlite"
$report = Join-Path $env:USERPROFILE "ovs-backups\online_voting-$stamp-report.json"
python .\scripts\migrate_sqlite_to_postgres.py --source $source --backup $backup --report $report
```

Only after reviewing the verified backup/report, rehearsing against a disposable PostgreSQL database, and receiving explicit approval, apply migrations to an empty PostgreSQL database and run the importer with `--execute` and its `DATABASE_URL` environment variable set. Do not point it at a populated or production destination. If import verification fails, the transaction rolls back; the SQLite source remains untouched. For rollback after a successful rehearsal, keep the application on its existing database and discard/restore only the separately created disposable PostgreSQL target. Production cutover and existing data migration require explicit approval.

For a production WSGI server, install `requirements.txt` and start:

```sh
gunicorn --bind 0.0.0.0:$PORT run:app
```

The migration command must run before the service starts against a fresh PostgreSQL database. `GET /api/health` checks database connectivity with a lightweight query and returns HTTP 503 when the database is unavailable.

## Seed demo data and run
For a normal setup, set `INITIAL_ADMIN_SETUP_KEY` in the backend `.env`, start the backend and frontend, and open `http://localhost:3000`. Choose **Admin Portal → Create New Admin Account** and enter the private setup key, administrator name, email, and a password of at least 12 characters. Setup closes automatically once an administrator exists. Remove the setup key from `.env` after the first admin is created.

For local college-project demonstrations, the Admin Registration page can create multiple admins without an invitation code. Enable this only on a local SQLite development server by setting `FLASK_DEBUG=true` and `ADMIN_REGISTRATION_ENABLED=true`. The backend additionally requires a loopback client address; registration is rejected outside debug mode, SQLite, or localhost. Keep `ADMIN_REGISTRATION_ENABLED=false` outside local development. Signed-in administrators can also create accounts from **Settings & System Status**. Public voter registration always assigns the voter role.

To load the optional demo election data, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `AUDITOR_EMAIL`, `AUDITOR_PASSWORD` and `DEMO_VOTER_PASSWORD` to your chosen local values in `.env`, then run:
```powershell
python seed.py
python run.py
```
API base URL: `http://127.0.0.1:5000`

The seed command has no built-in passwords and requires credentials from your local `.env`. It creates a demo auditor and voters for local testing.
- Voters: `voter1@example.com` through `voter5@example.com` / the configured `DEMO_VOTER_PASSWORD`

All demo voters are approved and eligible for both seeded elections.

### Admin password recovery
When SMTP is configured, the **Forgot Password** API returns the same generic response for known and unknown administrator email addresses. Reset tokens are random, single-use, expire after 15 minutes, and only SHA-256 token hashes are stored. The raw token is delivered only inside the reset email link, placed in the URL fragment so it is not sent to the web server in the HTTP request. Email delivery errors are logged by exception type only; a failed delivery consumes the generated token. Requests are rate-limited per hashed email and client address using the shared database.

Configure these backend variables through the deployment environment (never frontend `VITE_` variables): `ADMIN_PORTAL_URL`, `MAIL_SERVER`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_DEFAULT_SENDER`, and either `MAIL_USE_TLS=true` or `MAIL_USE_SSL=true` (not both). For example, port 587 normally uses STARTTLS and port 465 normally uses implicit TLS. In production, `ADMIN_PORTAL_URL` must be the Admin Static Site HTTPS origin and one of the two allowed `FRONTEND_ORIGINS`. The optional limits are `PASSWORD_RESET_IP_RATE_LIMIT` (default 20), `PASSWORD_RESET_EMAIL_RATE_LIMIT` (default 5), and `PASSWORD_RESET_RATE_WINDOW_SECONDS` (default 3600).

If mail is not fully configured, production recovery returns HTTP 503 without creating a token. The existing local-only recovery remains available only with debug mode, SQLite, and a loopback client; only that local development response contains a reset token.

Local recovery steps:
```powershell
$env:FLASK_DEBUG = "true"
.\.venv\Scripts\python.exe run.py
```
In another terminal, run `npm.cmd run dev` from the frontend folder. Open `http://localhost:3000/admin/login`, choose **Forgot Password?**, request a token for the admin email, then continue to **Reset Password** and enter a new password of at least 12 characters. The token is shown only in this local development flow. Once finished, stop the backend and turn debug mode off:
```powershell
$env:FLASK_DEBUG = "false"
```
Never enable debug mode on a public or production server. The local token is time-limited, single-use, and stored hashed.

If the existing admin cannot log in, the local-only CLI can reset the password without that admin session:
```powershell
$env:FLASK_DEBUG = "true"
.\.venv\Scripts\python.exe -m flask --app run.py admin-reset-password --email admin@example.com
```
The CLI prompts for a new password and is available only with debug mode and SQLite.

## Run tests
```powershell
pytest -q
```

## API conventions
Send JSON request bodies with `Content-Type: application/json`. Login uses Flask's signed, `HttpOnly` session cookie. For a browser frontend, send requests with credentials enabled (for example, `fetch(url, { credentials: "include" })`) and include the session's `X-CSRF-Token` on unsafe requests. CORS is restricted to `FRONTEND_ORIGINS` (with the singular `FRONTEND_ORIGIN` retained as a development fallback).

### Authentication
- `POST /api/auth/register` – `{ "full_name": "A User", "email": "a@example.com", "password": "at-least-8-chars" }`
- `POST /api/auth/login` – `{ "email": "...", "password": "..." }`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/admin-setup-status` and `POST /api/auth/admin-setup` – one-time-key-protected first administrator setup; disabled after an admin exists.
- `POST /api/auth/admin-register` – create an admin in explicitly enabled local development only (`FLASK_DEBUG=true`, `ADMIN_REGISTRATION_ENABLED=true`, SQLite, and loopback client).
- `POST /api/auth/admin/request-password-reset` and `POST /api/auth/admin/reset-password` – email-based production recovery, or loopback-only local development recovery when mail is unavailable.
- `POST /api/auth/send-otp` and `POST /api/auth/verify-otp` – return 501 until an SMTP delivery provider is implemented/configured.

### Voter
- `GET /api/voter/profile`
- `PUT /api/voter/profile`
- `GET /api/voter/elections`
- `GET /api/voter/elections/<id>`
- `GET /api/voter/elections/<id>/candidates`
- `POST /api/voter/elections/<id>/vote` – `{ "candidate_id": 1 }`
- `GET /api/voter/elections/<id>/voting-status`
- `GET /api/voter/notifications`

### Admin
- `POST /api/admin/administrators` – create an additional administrator; requires an authenticated admin session.
- `POST /api/admin/change-password` – change the authenticated administrator’s password.
- `GET /api/admin/dashboard`
- `GET /api/admin/voters`
- `PUT /api/admin/voters/<id>/verify` – `{ "status": "approved" }`
- `GET /api/admin/elections`
- `POST /api/admin/elections` – title, category, description, start_time and end_time (ISO 8601)
- `PUT /api/admin/elections/<id>`
- `DELETE /api/admin/elections/<id>`
- `POST /api/admin/elections/<id>/candidates` – `{ "name": "...", "description": "...", "manifesto": "..." }`
- `PUT /api/admin/candidates/<id>`
- `DELETE /api/admin/candidates/<id>`
- `POST /api/admin/elections/<id>/eligibility` – `{ "voter_id": 2 }`
- `GET /api/admin/elections/<id>/participation`
- `POST /api/admin/elections/<id>/publish-results`
- `GET /api/admin/audit-logs`
- `GET /api/admin/reports/<id>.pdf`

### Auditor and results
- `GET /api/auditor/dashboard`
- `GET /api/auditor/elections`
- `GET /api/auditor/elections/<id>/results`
- `GET /api/auditor/audit-logs`
- `GET /api/results/<id>` – published results only
- `GET /api/health` – backend and database connectivity check

## Frontend integration
Use the API base URL above and include session credentials. Add both deployed static-site origins to the backend `FRONTEND_ORIGINS` allowlist. Never store admin credentials in frontend source code.

## Known limitations / production hardening
- SMTP delivery must be configured and tested in the Render environment before relying on email recovery. OTP verification endpoints remain intentionally disabled (501).
- No production-grade identity proofing, cryptographic ballot secrecy, independent audit, coercion resistance or end-to-end verifiability.
- SQLite is suitable for a local demo, not high-concurrency election operations.
- HTTPS, secure secret management, backup/restore drills, security review and accessibility testing are required before any real deployment.
- Candidate image upload endpoint is not implemented; candidate photo field can store a future managed asset path.
- Do not expose raw ballot table records through APIs.
