# MilkLedger — Living Plan (actual progress)

> Derived from [`../IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md) (the original spec,
> kept unchanged). This file is the **living** version: it records what is actually
> built, and what is not. Status is only set to ✅ when it was **verified by running
> something**; otherwise it stays ❌ / 🟡 / ⬜.
>
> Legend: ✅ verified done · 🟡 partial · ❌ not done · ⬜ not started · 🚫 blocked

Last updated: 2026-10-23 (end of session 16)

---

## 1. Scope

Full-stack dairy ERP covering collection → production → sales → cash, with inventory
traceability, expenses, reporting, RBAC and audit logging.

- **Backend** — built. ✅ (verified: tests, migrations, live API; **104 tests**)
- **Frontend** — runs ✅ and is **feature-complete and hardened**. `tsc -b`/build green (no
  chunk-size warning), 63 unit tests pass, **67 Playwright specs pass across all 16 screens**;
  **all 16 routes are real** (Login, Dashboard, Collections, **Deliveries**, Production,
  Inventory, Sales, Payments, Expenses, Reports, Settings, Users, Audit, Products, Customers,
  Farmers) with **0 placeholders** and route-level code-splitting. See `FRONTEND.md`.
- **Ops/docs** — root `README.md` ✅ (session 13); `docker-compose.yml` and `.env.example` missing. ❌

---

## 2. Build order (from the original plan) — actual status

| # | Step | Status | Evidence / note |
|---|---|---|---|
| 1 | core config / security / db types | ✅ | `app/core/*`, `app/db/*`; ruff clean; migrations run |
| 2 | models + Alembic migration | ✅ | `alembic upgrade head` applied `4cd20d667592` on fresh SQLite (session 14 added the delivery tables; session 15 made profiles/items multi-product) |
| 3 | schemas + services (inventory & ledger first) | ✅ | all services present; concurrency tests pass |
| 4 | routers + main | ✅ | 95 operations / 70 paths in OpenAPI; live smoke test 200s |
| 5 | seed script | ✅ | BUG-1 fixed session 2; fresh DB → 600 collections / 35 batches / 268 sales / 55 payments / 22 expenses + **11 delivery profiles** (5 morning + 3 evening milk, 3 curd/paneer) |
| 6 | backend tests | ✅ | `pytest` → **104 passed** (session 15: 32 delivery tests; re-verified after BUG-4/BUG-5) |
| 7 | frontend scaffolding (Vite/Tailwind/design system) | ✅ | toolchain + tokens + ~25 primitives + `DataTable` + shell; `tsc -b` **0 errors**, `vite build` OK |
| 8 | frontend features wired to API | ✅ | **all 16 routes live** — Login / Dashboard / Collections / **Deliveries** / Production / Inventory / Sales / Payments / Expenses / Reports / Settings / Users / **Audit** / Products / Customers / Farmers; **0 placeholder routes** (the placeholder component itself was deleted) |
| 9 | Vitest unit tests, Playwright E2E | ✅ | vitest **63 passing** (12 files); Playwright **67/67 passing across all 16 screens** (adds the 3 read-only delivery specs and the language switch spec), Chromium installed |
| 10 | docker-compose, `.env.example`, README | 🟡 | root `README.md` written in session 13; `docker-compose.yml` and `.env.example` still missing |
| 11 | run everything, fix, verify | ✅ | backend verified end-to-end; frontend compiles/builds/runs, every screen is built, route-level **code-splitting is in place** (no chunk-size warning) and every screen has Playwright coverage. Remaining items are optional polish (see §7 / `FRONTEND.md §9`) |

---

## 3. Database schema — all tables present ✅

Verified present in `app/models/` and in the initial migration:

`users`, `farmers`, `milk_collections`, `farmer_payments`, `customers`, `products`,
`inventory_items`, `inventory_movements`, `production_batches` (+ `production_batch_inputs`),
`sales` (+ `sale_items`), `payments`, `expenses` (+ `expense_categories`),
`app_settings`, `audit_logs`, and (session 14) `customer_delivery_profiles`,
`delivery_registers` (+ `delivery_items`) — **21 tables** including `alembic_version`,
revision `4cd20d667592`.

---

## 4. API surface — implemented ✅

`GET /api/v1/openapi.json` reports **70 paths / 95 operations**, grouped as:

| tag | ops | tag | ops |
|---|---|---|---|
| auth | 5 | production | 5 |
| users | 4 | sales | 5 |
| farmers | 10 | payments | 4 |
| milk-collections | 6 | expenses | 9 |
| daily-deliveries | 5 | reports | 13 |
| delivery-profiles | 4 | audit | 2 |
| customers | 9 | settings | 2 |
| products | 7 | dashboard | 1 |
| inventory | 3 | system (`/health`) | 1 |

Every list endpoint advertises `page`/`page_size`/`q` + domain filters and the uniform
`{items, total, page, page_size, pages}` envelope.

---

## 5. Cross-cutting design decisions (kept from the spec, and honoured)

- **Money/quantity exactness** — `Money`/`Quantity`/`Percentage` TypeDecorators force
  `Decimal` round-trips with `ROUND_HALF_UP`; SQLite matches Postgres. ✅ (tests assert
  `60.00` moving-average, `1050.00` movement value, etc.)
- **Concurrency / overselling** — compare-and-swap `UPDATE` + dialect-aware
  `SELECT ... FOR UPDATE`; proven by `tests/test_concurrency.py` (8 threads, no oversell). ✅
- **History preservation** — no delete endpoints; `reverse` posts compensating movements
  and refuses double reversal. ✅ (covered by tests)
- **Auth** — JWT bearer + bcrypt; roles `admin` / `staff`; staff blocked from
  reversals/user/settings/audit. ✅ (covered by tests)
- **Derived balances** — `ledger.py` computes payables/receivables from postings, never
  mutable counters. ✅

---

## 6. Verification matrix (commands from the spec)

| Command (run from `backend/`) | Result |
|---|---|
| `alembic upgrade head` (fresh SQLite) | ✅ applied `4cd20d667592 (head)` (session 15; `c08d01047fb5` in session 14) |
| `python -m app.seed --reset` | ✅ session 2: 600 collections / 35 batches / 268 sales / 55 payments / 22 expenses; session 15 adds 11 delivery profiles (incl. curd/paneer) |
| `pytest -q` | ✅ **104 passed** — session 15 (32 delivery tests) after the BUG-4/BUG-5 fixes |
| `ruff check app tests` | ✅ clean (session 14 re-run, including `app/services/delivery.py`) |
| `ruff format --check app tests` | 🟡 51 files would be reformatted, 24 already formatted |
| live API smoke (`/health`, login, `/dashboard`, `/products`, `/inventory`, `/customers`, `/farmers`, `/reports/summary`) | ✅ all 200 |
| `npx tsc -b` (frontend/) | ✅ **0 errors** (re-verified session 14) |
| `npm run lint` (oxlint, incl. `e2e/`) | ✅ session 14: 0 errors |
| `npm run build` (vite, session 12) | ✅ success, **no chunk-size warning** — 2484 modules; entry js 357.67 kB / gzip 111.26 kB (was 937.50 kB / 263.00 kB); login first paint 496.24 kB raw (entry + its only static import) |
| `npm run test` (vitest) | ✅ session 16: **63 tests passing** (12 files) |
| `npx playwright test` | ✅ session 16: **67/67 passing** in Chromium — **all 16 screens** (3 read-only delivery specs + language switch) |
| live login + `/dashboard` via Vite proxy | ✅ real data (233.6 L, ₹13,683.40 sales, ₹4,220.73 GP) |
| live Sales lifecycle (create → read → reverse → filters) | ✅ session 3 (201 / correct totals / reversed / 106 unpaid / 105 credit-posted) |
| live Payments lifecycle (allocate → recalc → reverse → filters) | ✅ session 3b (balance 62 → 31 → 62) |
| read-after-write race probe | ✅ session 3b — **8/8 stale before** the fix, **0/8 after** |
| live Production lifecycle (draft → complete → reverse) | ✅ session 4 (stock conserved; 422 on output==input) |
| live Inventory lifecycle (spoilage → compensating adjust) | ✅ session 5 (21.628 → 20.628 → 21.628; four 422 rules) |
| live Directory (create/deactivate, payment, farmer payout) | ✅ session 6 — customer balance/statement shapes match; **409** on deactivating a customer who owes; 18/18 E2E |
| live Expenses (categories, list, report, E2E record → reverse) | ✅ session 7 — 10 categories; 20 rows; report aggregates by category; **22/22** E2E incl. Ctrl+K quick entry |
| live Reports (summary/profit/rows, CSV export, E2E) | ✅ session 8 — revenue ₹4,39,588.00 / gross ₹1,34,270.30 / net ₹61,771.81 (30d); 291 collections · 30 sales · 34 production · 4 expense · 6 product rows; CSV filename via `Content-Disposition`; **26/26** E2E |
| live Settings (list, update round-trip, E2E) | ✅ session 9 — 6 keys returned; `PUT /settings/business_name` round-tripped and **restored**; audit log shows the change pair; staff see the screen read-only; **32/32** E2E |
| live Users (list/filters, 422/409/403, admin-only E2E) | ✅ session 10 — 2 seeded accounts; `POST` 422 (short password) + 409 (duplicate email) with **no write**; self-`DELETE` 409; staff `GET /users` 403; a deactivated account's login → 401; create → promote → demote → deactivate round-trip; **38/38** E2E |
| live Audit (trail, filters, `changes` shapes, admin-only E2E) | ✅ session 11 — 25 distinct actions; page envelope ordered `id desc`; **11 distinct `entity_type` values** (so the filter is not derived from the action prefix); 3 `changes` shapes confirmed from real rows; `q` searches summary/actor/entity id; the diff spec wrote **and restored** a setting; staff blocked; **43/43** E2E |
| live Collections / Sales write paths (create → reverse → visibility) | ✅ session 12 — `POST /milk-collections` 201 (7.777 L); reversal hidden by default, visible with **`include_reversed=true`** (this mismatch was **FRONTEND-BUG-7**, now fixed in the UI); `POST /sales` 201 (INV-202610-00xxx) then reversed; a **sellable product with 0 stock is rejected 422** (so the spec resolves a stocked one from `/inventory`); **63/63** E2E |
| live Daily Deliveries (preview → confirm → correct) | ✅ session 14 — preview pre-filled 5 morning rows (128 L / ₹15,360); confirmed 129 L for 2026-10-22; admin correction 36→37 L with a reason → 130 L / ₹15,600, `correction_count = 1`, read-only inputs, audit rows for `delivery.confirm` / `delivery.correct`; duplicate confirm → 409, staff correction → 403 (covered by tests); **67/67** E2E. Session 15: migration applied live, multi-product preview verified (milk + curd/paneer rows, per-unit totals), three audited demo profiles added |
| live multi-product write path | ✅ covered by the 9 new backend tests and the new read-only add-extra E2E spec (extras are drafts until confirm; no live register was changed) |
| live language switch (session 16) | ✅ top-bar **नेपाली** switch translated nav/page titles/KPIs/settings, survived reload, then switched back to English; Playwright **67/67** |

---

## 7. Next up

No user-facing screen is missing: **all 16 routes are real, every screen is verified against the
live API, and each one now has Playwright coverage**. Route-level **code-splitting is done** (the
chunk-size warning is gone). What remains is optional polish:

1. Component tests for the two shared primitives with no direct test: `DataTable` / `ConfirmDialog`.
2. Verify the cmdk `Command.Dialog` `overlayClassName`/`contentClassName` props at runtime
   (**FRONTEND-BUG-1**), or switch to a Radix `Dialog` + `Command` composition.
3. Responsive verification (checklist **#11**): only desktop Chromium is exercised — add a mobile
   Playwright project and assert the mobile nav sheet + dense-table legibility.
4. Optional: `manualChunks` for vendor caching; lazily mount the command palette / quick-entry host
   on demand (both are now niceties, not fixes).
5. **Deliveries → money/stock** (design follow-up, not a defect): a confirmed register records the
   delivery and expected revenue but does not create invoices/receivables or move stock. Wiring
   that in (per-customer invoice and an inventory `out` movement in the same transaction, using the
   existing reversal rules) would make the register the single source for doorstep sales.

Backend seed bug is **fixed and verified**, so the frontend has real data. Ordered detail in
[`FRONTEND.md`](FRONTEND.md) §9 and [`PROGRESS.md`](PROGRESS.md) "Exact next steps".
