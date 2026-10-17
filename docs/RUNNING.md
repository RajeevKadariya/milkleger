# Running MilkLedger from scratch

Verified guide. Numbers/versions below were confirmed on this machine
(Python 3.14.7, Node v24.18.0, npm 11.16.0).

> ✅ **Scope note.** The backend is complete and the frontend is **feature-complete and hardened**:
> all **15 screens** are real — Login, Dashboard, Collections, Production, Inventory, Sales,
> Payments, Expenses, Reports, Settings, Users, Audit, Products, Customers and Farmers. There are
> **no placeholder routes left**, route-level **code-splitting is in place** (the chunk-size warning
> is gone) and **every screen has Playwright coverage** (**63/63**). The remaining items are
> *optional polish* — see §7.

---

## Quick start (one command)

`scripts/reinit.sh` performs all of §1–§2 for you: it creates the virtualenv, installs both
dependency sets, applies the Alembic schema, seeds demo data **only when the database is empty**,
then starts the API and the Vite dev server together.

```bash
scripts/reinit.sh                   # set up (idempotent) and run both servers
scripts/reinit.sh --fresh           # ⚠ DESTRUCTIVE: delete backend/dev.db, recreate + reseed, then run
scripts/reinit.sh --no-run          # set everything up but start nothing
scripts/reinit.sh --backend-only     # or --frontend-only
scripts/reinit.sh --no-install       # skip pip/npm install (deps already present)
scripts/reinit.sh --help
```

Press **Ctrl-C** to stop — the background API is shut down automatically too.

| Env var | Default | Purpose |
|---|---|---|
| `BACKEND_PORT` | `8010` | API port |
| `FRONTEND_PORT` | `5173` | Vite port (started with `--strictPort`, so it fails loudly instead of drifting to 5174) |
| `DATABASE_URL` | `sqlite:///./dev.db` | same semantics as §1.2 |
| `SECRET_KEY` | `dev-secret-key` | dev-only default |
| `PYTHON_BIN` | `python3` | interpreter used to build the venv |

It is **idempotent** and **non-destructive by default**: it never reseeds a populated database
and never deletes anything unless you pass `--fresh`. The steps below remain the authoritative
manual reference if you prefer to run each command yourself.

---

## 0. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Python | **>= 3.11** | Verified on 3.14.7. **3.12 recommended** — widest wheel availability for `psycopg`, `uvloop`, `bcrypt`. |
| Node.js | **`^20.19.0 \|\| >=22.12.0`** | Required by Vite 8 / `@vitejs/plugin-react`. Verified on v24.18.0. |
| npm | comes with Node | Verified 11.16.0 |
| Database | none, or PostgreSQL | SQLite needs zero setup (recommended below). |

The project lives in **two independent folders** — `backend/` and `frontend/` — with no
`docker-compose.yml`, no `.env` file and no `create_all`. You configure it with environment
variables, and the schema is created by **Alembic**.

---

## 1. Backend

All backend commands run **from the `backend/` directory**.

### 1.1 Create the virtualenv and install dependencies

```bash
cd backend

python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

python -m pip install --upgrade pip
pip install -r requirements.txt         # runtime deps
pip install -r requirements-dev.txt     # + pytest, pytest-cov, httpx, ruff (for tests/lint)
```

> `requirements-dev.txt` already starts with `-r requirements.txt`, so installing just the dev
> file is enough if you want everything.

### 1.2 Point it at a database (required)

There is **no default `.env`**, and the built-in default is PostgreSQL on `localhost:5432`.
If you don't set `DATABASE_URL`, the backend tries Postgres and **fails to start** — which
later shows up in the browser as a failed sign-in (see Troubleshooting).

**Option A — SQLite (zero setup, recommended):**

```bash
export DATABASE_URL="sqlite:///./dev.db"
```

* Three slashes = path relative to the current directory (`backend/dev.db`).
* Four slashes = absolute path, e.g. `sqlite:////tmp/opencode/ml_verify/dev.db`
  (the parent directory must already exist).

**Option B — PostgreSQL:**

```bash
export DATABASE_URL="postgresql+psycopg://milkleger:milkleger@localhost:5432/milkleger"
```

The `psycopg[binary]` driver is already in `requirements.txt`.

### 1.3 Set a secret key

```bash
export SECRET_KEY="dev-secret-key"
```

The default is `change-me-in-production`. It only *errors* when `ENVIRONMENT=production`, so
in development you can skip this — but setting it is cleaner.

### 1.4 Create the schema — **mandatory**

There is no `create_all` anywhere, so **nothing exists until you migrate**:

```bash
alembic upgrade head
```

(`python -m alembic upgrade head` if the `alembic` script isn't on your PATH.)
There is one revision: `d21a164df39b_initial_schema.py`.

### 1.5 Seed demo data

```bash
python -m app.seed --reset
```

* `--reset` wipes and regenerates business data. Drop it to seed into an existing DB.
* `--days 30` controls how much history is generated (default 30).
* Expected result: **600 milk collections / 35 batches / 268 sales / 55 customer payments /
  22 expenses / 10 farmer payments**, plus two users (admin + staff).
  (Verified by running this exact sequence against a brand-new SQLite file.)

### 1.6 Start the API

```bash
python -m uvicorn app.main:app --reload --port 8010
```

Verify:

```bash
curl http://127.0.0.1:8010/health
# {"status":"ok","app":"MilkLedger","environment":"development","database":"ok",...}
```

* Health is at **`/health`** — *not* `/api/v1/health`.
* Interactive API docs: <http://127.0.0.1:8010/docs>

---

## 2. Frontend

Open a **second terminal** (leave uvicorn running).

```bash
cd frontend
npm install
npm run dev
```

**Open the exact `Local:` URL it prints.** By default that is
<http://localhost:5173>. The dev server proxies `/api` → `http://127.0.0.1:8010`, so no CORS
configuration is needed.

* Backend on a different port?
  `VITE_API_TARGET=http://127.0.0.1:8080 npm run dev`
* Port 5173 busy? Vite **silently** moves to 5174 ("Port 5173 is in use, trying another
  one..."). Free it with `pkill -f "[v]ite"`, or pass `npm run dev -- --port 5174` and use
  that URL.

---

## 3. Sign in

The seeder creates these accounts (values come from `app/core/config.py`):

| Role | Email | Password |
|---|---|---|
| Admin | `admin@milkleger.app` | `Admin@12345` |
| Staff | `staff@milkleger.app` | `Staff@12345` |

On the login screen, the **"Fill demo credentials"** link populates the admin account for you.

---

## 4. Daily workflow (after first setup)

```bash
# terminal 1
cd backend && source .venv/bin/activate
export DATABASE_URL="sqlite:///./dev.db" SECRET_KEY=dev-secret-key
python -m uvicorn app.main:app --reload --port 8010

# terminal 2
cd frontend && npm run dev
```

You only need `alembic upgrade head` / `app.seed` again after changing the schema or if you
want fresh demo data.

---

## 5. Tests, lint and production build

```bash
# backend
cd backend && source .venv/bin/activate
pytest -q                      # 72 tests
ruff check app tests
ruff format app tests

# frontend
cd frontend
npm run test                   # vitest: 10 files, 46 tests  (alias: npx vitest run)
npm run lint                   # oxlint
npm run build                  # tsc -b && vite build  → dist/

# end-to-end — needs the backend AND the dev server running (§1–§2)
npx playwright install chromium   # once per machine (already done here)
npm run e2e                       # playwright: 63 specs — ALL 15 screens (login, dashboard, collections, production, inventory, sales, payments, expenses, reports, settings, users, audit, products, customers, farmers)
npm run e2e -- --ui               # interactive mode
```

`npm run preview` does **not** proxy `/api`, so a production bundle needs either
`VITE_API_BASE=http://127.0.0.1:8010/api/v1` at build time, or a reverse proxy in front of
`dist/`. CORS already allows `localhost:4173`.

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| **Sign-in fails** / network error in devtools | Backend not reachable. Vite's proxy answers `502` with an empty body. | `curl http://127.0.0.1:8010/health`. Usually uvicorn isn't running, or was started **without `DATABASE_URL`** and crashed on the Postgres default. |
| `ModuleNotFoundError: No module named 'app'` | venv not activated, or wrong directory | `source .venv/bin/activate` and run from `backend/`. |
| `no such table: ...` | Forgot the migration | `alembic upgrade head`. |
| `sqlite3.OperationalError: unable to open database file` | Parent directory of an absolute SQLite path doesn't exist | `mkdir -p` it, or use a relative URL. |
| `ValueError: SECRET_KEY must be set...` | `ENVIRONMENT=production` with the default key | Export a real `SECRET_KEY`. |
| Postgres connection refused | No Postgres listening | Start it and create the database, or switch to SQLite. |
| `npm run dev` starts on 5174 | A stale Vite still holds 5173 | Use the printed URL, or `pkill -f "[v]ite"`. |
| **The whole page is blank and a deleted file 404s** | Vite's dev-server module graph is stale after a module was **deleted** while Vite was running — every load still requests the removed path, so the SPA never mounts (`tsc` stays clean, which is misleading) | **Restart the dev server**: `pkill -f "[v]ite"` then `npm run dev`. Diagnose a blank page with a throwaway Playwright script that logs `page.on('response')` + `pageerror`. |
| Playwright fails at the login screen for *every* spec | Usually the symptom above (or the backend is down) | Fix the app first — the login page is every spec's precondition, so a broken app looks like broken specs. |
| **A reversed delivery / expense "disappears"** | The list endpoints (`GET /milk-collections`, `/expenses`) default to `include_reversed=false` — reversals are *intended* to leave the default view | Tick the screen's **Show reversed** filter, or inspect the Audit trail. For any new screen, pass `include_reversed=true` when the UI intends to show that state (**FRONTEND-BUG-7**). |
| **A route renders nothing / React throws about a missing Suspense boundary** | Session 12 made every screen *and the authenticated shell* lazy, so two `<Suspense>` boundaries exist: the shell's in `src/app/router.tsx` and the page's in `src/app/app-layout.tsx`. Removing `AppLayout`'s inner boundary (or importing `RouteFallback` from `app-layout.tsx` instead of `app/route-fallback.tsx`) breaks the split | Keep both boundaries; add new routes through `lazyPage()` in `src/app/router.tsx`. |
| `localhost` behaves oddly | Here it resolves to `::1` (IPv6) | Use `127.0.0.1` explicitly if unsure. |

---

## 7. Known gaps

* **Frontend:** **all 15 screens are real** — Login / Dashboard / Collections / **Production** /
  **Inventory** / Sales / Payments / **Expenses** / **Reports** / **Settings** / **Users** /
  **Audit** / **Products** / **Customers** / **Farmers**. No placeholder routes remain, and
  route-level **code-splitting is in place** (no chunk-size warning). Outstanding work is polish
  only: component tests for `DataTable`/`ConfirmDialog`, the cmdk props question
  (`FRONTEND-BUG-1`), and responsive verification (only desktop Chromium is exercised).
* **E2E coverage is complete:** **63 Playwright specs across all 15 screens** (Chromium installed).
  Directory / Expenses / Users / Audit / **Collections** / **Sales** write specs leave a few
  **inactive / reversed** `ZZ-QA …` rows (or uniquely-valued probes) and a handful of **immutable
  `setting.update` audit rows** — the API never hard-deletes, so a reversal leaves its compensating
  record. (The customers' small opening balances still count toward receivables.) Reports writes
  nothing, and Settings restores whatever it changed.
  `python -m app.seed --reset` restores pristine data.
* **The Collections list hides reversals by default.** `GET /milk-collections` (and `/expenses`)
  takes `include_reversed=false`; the page exposes a **Show reversed** filter for it (this was
  **FRONTEND-BUG-7** — the UI previously rendered a `Reversed` badge it could never show).
  Any *other* screen that displays a reversal state must send `include_reversed=true` too.
* **Demo data is editable and has drifted in `backend/dev.db`:** three product names differ from
  `seed.py` (`Full Cream Milk` → `… (buffalo)`, `Fresh Curd (1 kg)` → `Curd (1kg)`,
  `Desi Ghee (1 kg)` → `Ghee {(1kg)`) from `product.update` calls made **outside** this
  workstream. Left untouched; run `python -m app.seed --reset` only if you want the seeded names
  back.
* **Git:** the work is **committed and pushed to a private remote** —
  <https://github.com/RajeevKadariya/milkleger> (`master`, 3 commits: backend / frontend / docs).
  `.gitignore` coverage is complete (`frontend/.gitignore` + `backend/.gitignore`), so
  `node_modules/`, `dist/`, `test-results/`, `.venv/`, `__pycache__/` and the 1.7 MB `dev.db` are all
  excluded. Use `scripts/reinit.sh` after cloning — the DB is **not** in the repo; see
  `PROGRESS.md §0`.
* No `docker-compose.yml`, `.env.example` or root `README.md` yet; this file covers that role.
