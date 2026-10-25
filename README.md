# MilkLedger

A dairy-management application: milk collection from farmers, production, inventory, sales,
customer and farmer ledgers, expenses, reporting, and a daily delivery register for regular
customers — with role-based access and a full audit trail.

**FastAPI + SQLAlchemy** on the backend, **React 19 + TypeScript + Tailwind** on the frontend.
Both run locally with one command and need no database server (SQLite by default).

---

## Quick start

```bash
git clone https://github.com/RajeevKadariya/milkleger.git
cd milkleger
./run.sh
```

Then open **<http://localhost:5173>** and sign in:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@milkleger.app` | `Admin@12345` |
| Staff | `staff@milkleger.app` | `Staff@12345` |

The first run takes a few minutes (it downloads the Python and npm packages). Later runs start in
seconds.

`./run.sh` checks the machine, creates `backend/.venv` if needed, installs dependencies **only when
something is missing or has changed**, applies the database schema, loads demo data **only into an
empty database**, then starts the API and the web app together. **Ctrl-C** stops both.

### Options

```bash
./run.sh                  # install anything missing, prepare the database, run both servers
./run.sh --fresh          # ⚠ DELETE the database, recreate it and reseed demo data
./run.sh --no-run         # install and prepare only (start nothing)
./run.sh --force-install  # reinstall the Python and npm packages anyway
./run.sh --open           # open the web app in a browser once it is up
./run.sh --help
```

Safe to run repeatedly: a database with data in it is never reseeded, and nothing is deleted unless
you pass `--fresh` (which asks for confirmation first).

### Requirements

| Tool | Version |
|---|---|
| Python | **3.11 or newer** (tested on 3.14.7) |
| Node.js | **20.19+ or 22.12+** (tested on 24.18.0) — npm comes with it |
| curl | any (used to check the API is up) |

Nothing else. SQLite ships with Python, so there is no database to install or start.

---

## What you can do

| Screen | Purpose |
|---|---|
| **Dashboard** | Today's collections, production, sales, receivables, low stock, recent activity |
| **Collections** | Record milk deliveries per farmer and shift; reverse a mistaken entry with a reason |
| **Deliveries** | Pre-filled daily register for regular customers and their products: edit exceptions, skip, add a one-off curd/paneer, confirm, correct |
| **Production** | Turn raw milk into products, consuming inputs and creating stock |
| **Inventory** | Stock on hand, movements and manual adjustments |
| **Sales** | Invoices with line items, payments against them, reversals |
| **Payments** | Customer receipts and farmer payouts, with outstanding balances |
| **Expenses** | Categorised expenses, filtering and reversal |
| **Reports** | Date-ranged summaries with CSV export |
| **Settings** | Business name, currency, default milk rate, fiscal year, low-stock alerts |
| **Users** | Create/deactivate accounts and change roles *(admin only)* |
| **Audit** | Every recorded action with actor, entity, timestamp and a diff |
| **Products / Customers / Farmers** | Master data and ledgers |

A good five-minute tour: sign in, open **Collections** and add one, then **Production**, then
**Sales**, then **Reports** — the dashboard totals move as you go.

Keyboard: **Ctrl-K** (⌘-K on a Mac) opens the command palette — jump to any screen, search
customers/farmers/products, or start a new collection, sale, payment, expense, production batch or
stock adjustment without leaving the keyboard. Theme (light / dark / system), language
(English / नेपाली) and table density are behind the **gear icon** in the top bar, and all three
persist across sessions.

API documentation (interactive): **<http://127.0.0.1:8010/docs>**.

---

## Where the data is

Everything is stored in **one file: `backend/dev.db`** (SQLite). It is not in git — a fresh clone
gets demo data on the first `./run.sh`.

Inspect it without installing anything:

```bash
scripts/db.sh                                  # every table + row counts
scripts/db.sh "select * from users"
scripts/db.sh "select * from milk_collections order by id desc limit 10"
scripts/db.sh --schema sales                   # the CREATE TABLE statement
scripts/db.sh -i                               # interactive SQL, .quit to leave
```

It is **read-only by default**; add `--write` to modify rows. You can also open `backend/dev.db` in
[DB Browser for SQLite](https://sqlitebrowser.org/) or a SQLite viewer extension.

While the app runs, `dev.db-wal` and `dev.db-shm` sit next to the file. They are part of the
database — **copy all three** if you copy it by hand, or stop the app first.

Prefer the app for changes: the API enforces stock, balances, reversals and the audit trail, and raw
SQL skips all of that. `./run.sh --fresh` is the reset button.

---

## Configuration

Set these as environment variables before `./run.sh` (all optional):

| Variable | Default | Purpose |
|---|---|---|
| `BACKEND_PORT` | `8010` | API port |
| `FRONTEND_PORT` | `5173` | Web app port |
| `DATABASE_URL` | `sqlite:///./dev.db` | Relative to `backend/`. PostgreSQL works too: `postgresql+psycopg://user:pass@host:5432/db` |
| `SECRET_KEY` | `dev-secret-key` | JWT signing key — **must** be changed for anything real |
| `PYTHON_BIN` | `python3` | Interpreter used to build the virtualenv |

---

## Project layout

```text
run.sh              one-command start (install → migrate → seed → serve)
scripts/
  reinit.sh         same setup with developer switches (--backend-only, --no-install, …)
  db.sh / db.py     read-only database inspector
backend/            FastAPI app, SQLAlchemy models, Alembic migrations, pytest suite
frontend/           React app, components, Playwright end-to-end tests
docs/               plan, progress, architecture notes, runbook, action log
```

---

## Development

```bash
# backend
cd backend && source .venv/bin/activate
export DATABASE_URL="sqlite:///./dev.db" SECRET_KEY=dev-secret-key
pytest -q                       # 104 tests
ruff check app                   # lint

# frontend
cd frontend
npm run lint                     # oxlint
npm run test                     # vitest (63 tests)
npm run build                    # type-check + production build
npm run e2e                      # Playwright — needs the stack running (67 tests)
```

---

## Documentation

| File | Contents |
|---|---|
| [`docs/RUNNING.md`](docs/RUNNING.md) | Step-by-step setup, database access, troubleshooting |
| [`docs/FRONTEND.md`](docs/FRONTEND.md) | Frontend architecture, components, decisions and gotchas |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Current status, known issues, handoff notes |
| [`docs/PLAN.md`](docs/PLAN.md) | Implementation plan with per-step status |
| [`docs/ACTION_LOG.md`](docs/ACTION_LOG.md) | Append-only log of every action taken |

---

## Notes and limitations

- **This is a development setup.** `SECRET_KEY` and the demo passwords are defaults, and the app
  serves over plain HTTP. Change them before exposing it to anyone.
- **SQLite by default**, which is ideal for local use and a single small deployment. Point
  `DATABASE_URL` at PostgreSQL for anything with concurrent writers.
- **No container or deployment config yet** — no `Dockerfile` / `docker-compose.yml`.
- The UI is verified in **desktop Chromium** (Playwright); it is responsive but not yet tested
  automatically on phones.
- Formatted for **Indian dairy operations**: litres, ₹ amounts, morning/evening shifts. The interface
can be switched between **English and conversational Nepali** from the top-bar preferences or
**Settings → Language**.
