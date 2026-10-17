# MilkLedger — Implementation Plan

## Scope

A full-stack dairy management ERP covering the collection → production → sales → cash cycle,
with inventory traceability, expense capture, reporting, role-based auth, and audit logging.

## Architecture

```
test-projects/
├── docker-compose.yml          # postgres + api + web
├── .env.example
├── README.md
├── backend/                    # FastAPI + SQLAlchemy 2.0 + Alembic
│   ├── app/
│   │   ├── main.py             # app factory, CORS, error handlers, /health
│   │   ├── core/               # settings, security (JWT+bcrypt), logging
│   │   ├── db/                 # engine/session, declarative Base, custom columns
│   │   ├── models/             # ORM entities
│   │   ├── schemas/            # Pydantic v2 request/response contracts
│   │   ├── services/           # business logic (inventory, sales, ledger, audit)
│   │   ├── api/v1/endpoints/   # routers
│   │   └── seed.py             # reproducible demo data
│   ├── alembic/                # migrations
│   └── tests/                  # pytest unit + integration
└── frontend/                   # React + TS + Vite + Tailwind + shadcn/ui
    ├── src/components/ui/      # shadcn primitives (vendored, no CLI needed)
    ├── src/features/*          # one folder per workflow
    ├── src/lib/api.ts          # typed API client
    └── e2e/                    # Playwright specs
```

### Money & quantity handling
* All monetary columns are `NUMERIC(18,2)`, all quantities `NUMERIC(14,3)`.
* Python side uses `decimal.Decimal` exclusively; a `money()` helper applies
  `ROUND_HALF_UP` at 2dp and `qty()` at 3dp before persisting.
* Pydantic schemas use `Decimal` (never `float`) for money/quantity fields.

### Concurrency / overselling
* Stock is held in a single `inventory_items` row per product.
* Every stock decrement is an **atomic conditional UPDATE**
  (`UPDATE ... SET qty = qty - :n WHERE product_id = :p AND qty >= :n`).
  Zero affected rows ⇒ `InsufficientStockError` ⇒ HTTP 409.
* On PostgreSQL, `SELECT ... FOR UPDATE` (`with_for_update()`) additionally
  serialises invoice/batch numbering. The helper is dialect-aware so SQLite
  tests still run.

### History preservation
* Financial documents carry a `status` (`posted` / `reversed`).
* "Delete" endpoints do not exist; instead `POST /…/{id}/reverse` creates
  compensating inventory movements and a reversal audit entry, marks the
  document reversed, and refuses double reversal.

### Auth
* JWT bearer tokens, bcrypt password hashing.
* Roles: `admin` (all), `staff` (operational, cannot manage users/settings or
  reverse financial documents / view audit log).

## Database schema (tables)

| Table | Purpose |
|---|---|
| `users` | accounts, role, active flag |
| `farmers` | suppliers + default rate |
| `milk_collections` | farmer, date, shift, qty, fat/snf, rate, amount |
| `farmer_payments` | settlements paid to farmers |
| `customers` | buyers, credit limit, opening balance |
| `products` | raw milk / yogurt / paneer / configurable |
| `inventory_items` | on-hand qty + moving average cost per product |
| `inventory_movements` | append-only ledger (opening/purchase/production/sale/spoilage/adjustment/reversal) |
| `production_batches` (+ `production_batch_inputs`) | inputs → outputs + waste |
| `sales` (+ `sale_items`) | cash/credit invoices |
| `payments` | customer receipts (invoice-linked or on-account) |
| `expenses` (+ `expense_categories`) | categorised spend, optional attachment |
| `app_settings` | key/value config (default milk rate, currency) |
| `audit_logs` | actor, action, entity, before/after JSON |

## API contracts (v1, all under `/api/v1`)

* `POST /auth/login` (form), `POST /auth/refresh`, `GET /auth/me`
* `GET/POST/PATCH /farmers`, `GET /farmers/{id}/collections`, `GET /farmers/{id}/statement`
* `GET/POST/PATCH /milk-collections`, `GET /milk-collections/summary`
* `GET/POST/PATCH /customers`, `GET /customers/{id}/statement`
* `GET/POST/PATCH /products`, `POST /products/{id}/adjust`
* `GET /inventory`, `GET /inventory/movements`
* `GET/POST /production-batches`, `POST /production-batches/{id}/complete|reverse`
* `GET/POST /sales`, `GET /sales/{id}`, `POST /sales/{id}/reverse`
* `GET/POST /payments`, `POST /payments/{id}/reverse`
* `GET/POST /expenses`, `GET /expenses/categories`
* `GET /dashboard`
* `GET /reports/summary|collections|sales|production|expenses|profit`, `GET /reports/*/export` (CSV)
* `GET /audit-logs`
* `GET/PUT /settings`

Every list endpoint supports `page`, `page_size`, `q` (search) and domain filters,
and returns `{items, total, page, page_size, pages}`.

## Build order

1. core config/security/db types
2. models + Alembic migration
3. schemas + services (inventory & ledger first)
4. routers + main
5. seed script
6. backend tests
7. frontend scaffolding (Vite/Tailwind/shadcn primitives)
8. frontend features wired to API
9. Vitest unit tests, Playwright E2E
10. docker-compose, .env.example, README
11. run everything, fix, verify

## Verification (commands actually run)

```
alembic upgrade head            # both sqlite:/// and postgres
python -m app.seed --reset
pytest -q                       # backend unit + integration
npm run typecheck && npm run build
npm run test                    # vitest
npx playwright test             # e2e
```

> Note: this sandbox has no Docker/PostgreSQL daemon, so the Postgres path is
> exercised through CI/Docker Compose as documented; the identical SQLAlchemy
> codebase is verified here against SQLite.
