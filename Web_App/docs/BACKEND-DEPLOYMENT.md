# Deploy the CoJ server to Azure

This package contains a new backend implementation, not an edit to the remotely supplied API. It can run independently or be merged into that backend by its owner. Do not assume its username/password sessions will authenticate to the old API.

## Same-origin deployment (recommended)

1. Build the frontend using the supplied `.env.example`: empty VITE_AZURE_API_ORIGIN and VITE_DATA_PROVIDER=azure. Run npm ci and npm run build. `htdocs/` is the generated frontend.
2. Review `server/` and the downloaded original contract. Test against a development copy of the database. Set DATABASE_URL in the server process; no database credentials in VITE variables.
3. Use an Azure Linux App Service with a supported Python 3.12 runtime, or deploy the supplied Dockerfile. The startup command for Python is `python -m uvicorn main:app --app-dir server --host 0.0.0.0 --port 8000`. Install root requirements.txt during deployment. The container exposes port 8000; configure the App Service container port accordingly.
4. Set APP_ENV=production and DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require. Use a Key Vault reference for DATABASE_URL and grant the app identity permission to resolve it. Production explicitly refuses SQLite. Provision a least-privileged database user; coordinate initial DDL permissions with the database owner. The server creates its own coj_app_* tables and does not rewrite existing tables.
5. Keep the App Service outbound VNet integration and matching private DNS configuration from your infrastructure. Confirm health/database from the running app. HTTPS must be enforced, because production session cookies are Secure.
6. Initialize an administrator through `server/manage.py create-user --username ... --role "System Administrator"` using a controlled console with the same DATABASE_URL. Password input is hidden. Do not run the sample-data command in production.
7. Deploy frontend and backend together. The browser uses /api routes on the same origin, and sessions use HttpOnly SameSite=Lax cookies. The backend checks X-CoJ-Request plus allowed origins for cookie-authenticated writes.
8. If using Vite locally, permit http://localhost:5173 and http://127.0.0.1:5173 in CORS_ORIGINS. If hosting frontend separately, cross-site cookie support and deployment topology need explicit review; the default is SAME ORIGIN. InfinityFree cannot run this Python backend. Hosting htdocs alone does not start the full program.
9. Test citizen/staff ownership, request validation, login/session expiry, idempotency, query persistence, file isolation, adjustment approvals and database backup/restore before using real records.

## Existing municipal records

The SQLAlchemy schema is new and isolated. Existing property/customer/invoice identifiers must be mapped or migrated from the supplied API's schema. That schema/source was not provided; automatically guessing mappings would risk corrupting financial data. Use /api/admin users/properties for project records, or adapt repositories after the owner supplies the database schema and source. The old Azure API can remain running while this application is tested on a separate development app/database.

## Production functionality still dependent on external services

Bank checkout/callback verification, email/SMS delivery, refund payout, malware scanning, official tariffs/eligibility, scheduled service reminders and monitoring need explicit providers, rules and credentials. The code does not mark those operations as connected. Gateway checkout returns 503. Staff payment confirmation posts an approved reconciliation reference and prevents duplicate references.

## Database schema and migrations

The baseline tables are defined in server/models.py: users, sessions, records, ledger and login attempts. `manage.py init` creates missing baseline tables. This initial version does not automatically alter an existing coj_app_* schema. Future schema changes need reviewed SQL/Alembic migrations and backups. Generic record payloads use JSON; indexes separate kind, owner and property. Financial amounts and unique posting keys are dedicated relational fields.

## Authentication choice

Username and password are verified by the server using salted PBKDF2-SHA256 with 600,000 iterations. Sessions expire after one hour and can be revoked. Tokens are random opaque identifiers; this implementation does not use the old API's unknown bearer issuer. Browser cookies are HttpOnly and Secure in production. Staff roles are assigned only by administrators. Public registration always creates a Citizen and never grants municipal ownership by itself.
