# CoJ Billing — runnable frontend and backend

CoJ-branded React frontend plus a Python/FastAPI server with username/password authentication and persistent records. The server implements the supplied route structure and additional project workflows. It is a separate implementation; the existing Azure service has NOT been modified and its database records have NOT been migrated.

## Run on Windows

Requires Python 3.12 and Node 24. Open this project folder in VS Code.

First build the frontend:

```powershell
npm ci
npm run build
cd server
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py create-user --username admin --role "System Administrator"
```

Enter your own password when prompted. No default administrator password is shipped.

Optional fictional citizen account and invoice:

```powershell
.\.venv\Scripts\python.exe manage.py sample --username citizen
```

Enter a citizen password when prompted, then start the program:

```powershell
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open **http://127.0.0.1:8000** and sign in with the account you created. API documentation: **http://127.0.0.1:8000/docs**. The server serves both the frontend and APIs, so no cross-origin setup is required locally. Records persist in `server/coj-local.db` when you start from the server folder.

For editing, keep the backend running and run `npm run dev` from the project root in a second terminal. Vite proxies API calls to port 8000.

## Program files

- `server/main.py`: HTTP routes, session login/logout, application workflows, evidence uploads and static frontend hosting.
- `server/services.py`: OOP billing rules, pending/confirmed payments, invoice generation, ledger posting and approvals.
- `server/models.py`: persistent tables and SQLAlchemy database connections.
- `server/security.py`: password hashing, sessions, login throttling, ownership/role helpers and user creation.
- `server/manage.py`: explicit schema/user initialization and optional fictional sample data.
- `src/domain/azure.ts`: frontend API client with cookie-based username/password sessions.
- `src/views/AzureWorkspace.tsx`: task forms and record views for the backend.

## Implemented project workflows

Username/password login, logout, public citizen registration, password change, admin user creation/role assignment/disabling; property records/verified staff ownership assignment; tariff maintenance, readings and invoice generation; account summaries, invoice statements; pending payment records, staff confirmation, duplicate-reference protection and receipts; queries, follow-ups, private staff notes and status updates; evidence uploads/downloads; arrangements, rebate/refund applications, adjustment requests and manager decisions; notifications/preferences, audit log and capped reports.

Money is posted in integer minor units. Original invoice amounts remain unchanged when an approved adjustment posts a ledger entry. Pending payments never reduce balances. An original reading already used in an invoice cannot be rewritten. Login sessions use random opaque tokens stored as hashes in the server database and HttpOnly browser cookies.

## Remaining external integrations and limitations

- No access to the existing Azure backend source, deployment or database credentials was supplied. Existing service and resident records remain untouched.
- Azure production requires PostgreSQL `DATABASE_URL`, App Service deployment, networking and Key Vault configuration. New application tables use the `coj_app_` prefix. Map/import existing municipal records deliberately; they are not loaded automatically.
- Real card checkout, bank callbacks, email/SMS delivery, refund payouts, malware scanning and official municipal billing/rebate rules require providers and approved specifications. Checkout returns an explicit 503 until a provider is integrated; payment confirmation is a staff reconciliation action, not proof automatically obtained from a bank.
- Invoice generation uses a basic project rule: successive service-reading difference multiplied by configured flat tariff rate. This is not a complete official CoJ tariff engine. Numeric effective_from/effective_to semantics from the supplied API remain unconfirmed; the project generator currently uses current tariffs, without tier bands or official taxes/proration. Rebates and arrangements store reviewed applications; no official eligibility engine or scheduled enforcement is implied.
- Documents are limited to 5 MB PDF/PNG/JPEG signatures and downloaded as attachments. Production needs malware scanning and durable object storage; signature checks alone do not make a file safe.
- Lists and reports currently cap at 200 records. Production requires pagination and complete aggregate reporting.
- Password change is implemented; automated forgotten-password email recovery is not configured. Administrator password recovery can be performed with controlled server/database operations; there is no unauthenticated reset bypass.
- This UI is a functional task workspace with real forms and saved records. The older visual demo pages remain in source but are not automatically mapped to the new server data model.

Read `docs/BACKEND-DEPLOYMENT.md` before deploying.

## Validation

```powershell
npm test
npm run build
cd server
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```

Verified: 33 frontend tests, 13 backend tests, TypeScript/build and the local browser sign-in/query persistence flow. No live bank transactions or changes to the supplied Azure service were made during verification.
