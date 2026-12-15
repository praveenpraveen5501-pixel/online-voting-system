# Online Voting System – Backend

A Flask + SQLite educational prototype for small community, college, club and department elections. It implements voter/admin/auditor roles, eligibility, candidate management, ballot submission, result publication, audit logs and reporting.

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
Edit `.env` and set a unique `SECRET_KEY`, `FRONTEND_ORIGIN`, and a one-time `INITIAL_ADMIN_SETUP_KEY`. Generate the setup key with `python -c "import secrets; print(secrets.token_urlsafe(32))"` and keep it private. The default database is created automatically in the Flask instance folder.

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
The **Forgot Password** page uses a single-use token that expires after 15 minutes. No email sender is configured, so the backend only issues and returns a reset token when `FLASK_DEBUG=true`, SQLite is active, and the request comes from a loopback address. The token is stored as a SHA-256 hash and is never logged. Outside that local-development configuration, the API reports that no email was sent and does not change the password.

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
Send JSON request bodies with `Content-Type: application/json`. Login uses a server-side Flask session cookie. For a browser frontend, send requests with credentials enabled (for example, `fetch(url, { credentials: "include" })`). CORS is restricted to `FRONTEND_ORIGIN`.

### Authentication
- `POST /api/auth/register` – `{ "full_name": "A User", "email": "a@example.com", "password": "at-least-8-chars" }`
- `POST /api/auth/login` – `{ "email": "...", "password": "..." }`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `GET /api/auth/admin-setup-status` and `POST /api/auth/admin-setup` – one-time-key-protected first administrator setup; disabled after an admin exists.
- `POST /api/auth/admin-register` – create an admin in explicitly enabled local development only (`FLASK_DEBUG=true`, `ADMIN_REGISTRATION_ENABLED=true`, SQLite, and loopback client).
- `POST /api/auth/admin/request-password-reset` and `POST /api/auth/admin/reset-password` – development-only local reset flow until email delivery is configured.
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
- `GET /api/health`

## Frontend integration
Use the API base URL above and include session credentials. Keep the frontend origin equal to `FRONTEND_ORIGIN`. Never store admin credentials in frontend source code.

## Known limitations / production hardening
- OTP endpoints are intentionally disabled (501); SMTP delivery and verification must be implemented before relying on OTP.
- Admin password recovery returns 501 outside local debug+SQLite until a real email delivery provider is configured.
- No production-grade identity proofing, cryptographic ballot secrecy, independent audit, coercion resistance or end-to-end verifiability.
- SQLite is suitable for a local demo, not high-concurrency election operations.
- Rate limiting and CSRF middleware are not enabled in this initial local API build; add a production-grade limiter and a deliberate CSRF strategy before deployment.
- HTTPS, secure secret management, backup/restore drills, security review and accessibility testing are required before any real deployment.
- Candidate image upload endpoint is not implemented; candidate photo field can store a future managed asset path.
- Do not expose raw ballot table records through APIs.
