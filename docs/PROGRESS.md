# MilkLedger — Progress & Handoff

Last updated: 2026-10-23 (session 16)
Backend root: `backend/` · Frontend root: `frontend/` · Docs: `docs/`

> **Resume here (next session).** Backend and frontend are **complete**: all **16 routes are real
> screens** (no placeholders), route-level code-splitting is in place, and **all 16 screens are
> covered by Playwright** — **67/67 specs pass**. New in session 14: the **Daily Delivery
> Register** (`/deliveries`); extended in session 15 so a regular can receive **several products
> per shift** (milk + curd + paneer), plus **one-off extras**. Session 16 adds an **English /
> conversational Nepali** interface switch and removes developer-facing copy. The only items left
> are optional polish: a component test for `DataTable`/`ConfirmDialog`, the long-standing
> `FRONTEND-BUG-1` (cmdk props), and backend hygiene. Full detail in §7 and §8.
> **Start the whole stack with one command: `./run.sh`** (see `RUNNING.md → Quick start`; add
> `--fresh` for a clean DB). Inspect the database with `scripts/db.sh` (nothing to install).
> The dev stack (backend `:8010`, Vite `:5173`) **is running** (session 16); `./run.sh` reuses it.
>
> ⚠️ **The directory IS a git repository** (`git init` was run by the user; branch `master`), and on
> the user's instruction the work is now **committed and pushed to a private remote**:
> <https://github.com/RajeevKadariya/milkleger> (5 commits; working tree has the uncommitted session-16 language work). See §0. The
> session-13 and session-14 files were committed in `802131c`; the **session-16 language work is
> uncommitted** — the standing instruction is to commit only when asked.

> Everything marked ✅ was confirmed by **running a command**. Anything not run is marked
> 🟡 (written, unverified) or ❌ (not done). See `FRONTEND.md` for the deep frontend detail.

---

## 0. Repository state (read first)

- **Committed and pushed to a private remote — on the user's explicit instruction.**
  "sure lets commit it to a private repo for now" was the authorisation; before it, **no git write
  command had ever been run** by this workstream. Now: branch `master` tracking
  `origin` → <https://github.com/RajeevKadariya/milkleger> (**PRIVATE**, verified via
  `gh repo view --json visibility`), **5 commits**, 275 files tracked, with the session-16 language
  work and one deliberately-excluded stray file (below) uncommitted.
  | Commit | Scope |
  |---|---|
  | `2f6a56f` | `backend/` — FastAPI dairy ERP API (83 files) |
  | `a8e863e` | `frontend/` — React + Vite client (164 files) |
  | `724693e` | `docs/`, `IMPLEMENTATION_PLAN.md`, `FRONTEND-PLANS.md`, `scripts/reinit.sh` (8 files) |
  | `802131c` | multi-product daily delivery register + runbook/README/docs updates |
  It was **split into area commits** rather than one initial import, so the history is reviewable
  and bisectable; the docs commits record the state at each handoff.
- **Excluded on purpose:** `scripts/package-lock.json` — an 86-byte npm artifact
  (`{"name":"scripts","packages":{}}`) with **no `package.json`** beside it, created on 2026-10-16
  07:22. It is junk rather than project state, so it was left **untracked** instead of being put in
  history. Delete it if you agree; nothing depends on it.
- **Session 13 files were committed** in `802131c`: `run.sh`, `README.md`, `scripts/db.sh` +
  `scripts/db.py`, and the root `.gitignore`. **Uncommitted since session 16:** the language
  provider/dictionary, preference field, language controls, translated primitives/pages, new
  unit/E2E tests, and these docs. Nothing is committed without asking.
- **Nothing was discarded or deleted** in any session. Files were only **added** (backend seed edit +
  entire `frontend/` + `docs/`).
  *Amended in session 11:* two files were **deleted because they became dead code**, with the
  justification recorded in `ACTION_LOG.md`:
  `src/features/misc/placeholder-page.tsx` (the last placeholder route, `/audit`, is now a real
  screen — nothing imports it) and `src/features/reports/report-range.tsx` (its date-range control
  was **moved**, not dropped, to `src/components/data/date-range-control.tsx` +
  `src/lib/date-range.ts` so Audit could reuse it instead of duplicating it). No user-authored
  content was touched. **No deletions in session 12.**
- **`.gitignore` coverage was completed in session 12.** `frontend/.gitignore` (Vite scaffold)
  already covered `node_modules/`, `dist/`, `test-results/`, `playwright-report/`. There was **no
  `backend/.gitignore`**, so a `git add .` would have committed `backend/dev.db` (+ `-shm`/`-wal`,
  **1.7 MB of live workspace data**) and dozens of `__pycache__/*.pyc` files — including a **stale
  `.pyc` for a migration module that no longer exists**
  (`ff77d0c2b323_initial_schema` — the repo has a single revision, `d21a164df39b`). Added
  `backend/.gitignore` (Python caches, `.venv/`, `*.db`, `.env`); `git ls-files --others
  --exclude-standard` now yields **255 files, with no database or bytecode**.
- **Do not commit further without asking.** The initial import is pushed; keep to the same convention
  (one logical change per commit, docs updated in the same commit).

---

## 1. Backend — COMPLETE & VERIFIED ✅

FastAPI + SQLAlchemy 2.0 + Alembic backend covering collection → production → sales →
cash, with exact-decimal accounting, concurrency-safe inventory, reversals, RBAC & audit.

- `alembic upgrade head` on a fresh SQLite DB → applied `4cd20d667592 (head)`. ✅
- `pytest -q` → **104 passed** (session 15: 32 delivery tests + the existing 72). ✅
- `ruff check app tests alembic` → **All checks passed!** ✅
- `ruff format --check app tests` → **51 files would be reformatted, 24 already formatted**.
  🟡 cosmetic drift; `ruff format` never run.
- Live smoke (health, login, dashboard, products, inventory, customers, farmers,
  `/reports/summary`) → all **HTTP 200**. ✅
- OpenAPI: **65 paths / 86 operations**; the delivery endpoints are
  `/daily-deliveries` (preview, list, confirm, detail, correct) and `/delivery-profiles`
  (list, create, update, deactivate). ✅
- Python **3.14.7**.
- **Seed BUG-1 FIXED & VERIFIED** — see §3. Fresh DB now seeds
  600 collections / 35 batches / 268 sales / 55 payments / 22 expenses, plus **5 morning and
  3 evening milk profiles + 3 curd/paneer profiles** (session 15).
- Schema: **21 tables** (20 domain + `alembic_version`), revision `4cd20d667592`.

Missing from the original spec (still): `.env.example` and `docker-compose.yml`. A root
`README.md` was added in session 13.

---

## 2. Frontend — FEATURE-COMPLETE; 16 real screens, 0 placeholders ✅

See **[`FRONTEND.md`](FRONTEND.md)** for the authoritative detail. Summary:

- **Verified session 16:** `npx tsc -b` → **0 errors**; `npm run lint` → **0 errors**
  (existing warnings, consistent with the rest of the codebase); `npx vitest run` → **63 tests
  pass** (12 files); `npx playwright test` → **67/67** pass in Chromium against the live stack,
  covering **all 16 screens** and the language switch.
- **Route-level code-splitting (session 12):** every screen is a `lazyPage(...)` chunk and the
  authenticated shell is deferred too, so `/login` no longer downloads the sidebar, command
  palette or quick-entry forms. `LoginPage` stays eager on purpose (it is the entry point).
- **Real screens (16):** **Login**, **Dashboard** (6 KPIs, low stock, top debtors, recent sales),
  **Collections** (summary, `DataTable` with date/shift filters + search, reversal dialog),
  **Deliveries** (session 14; multi-product session 15: date + shift selector, pre-filled
  editable register for every standing product, per-row usual-vs-today comparison, skip/revert,
  one-off extra products, unit-aware litres/kg/pieces totals and revenue summary, draft
  persistence, confirm review, admin-only audited correction, manage-regulars dialog),
  **Production** (batch list with date/status/product filters, multi-input batch-create form
  with live cost/yield estimates, **slide-over batch detail**, complete + admin reverse),
  **Inventory** (valuation KPIs, stock table with category/low-stock/zero filters, **movement
  ledger** tab, **slide-over stock detail**, adjustment dialog),
  **Sales** (line-item invoice form, date/type/status/unpaid filters, **slide-over invoice
  detail**, reversal dialog), **Payments** (filters, invoice allocation, reversal),
  **Expenses** (range spend/entries/top-category KPIs, filters incl. category + show-reversed,
  create/edit form with inline category creation, **slide-over detail**, admin reverse),
  **Reports** (date-range presets + custom, six views: overview KPIs + P&L + category/product
  breakdowns; client-sorted/paginated tables for sales, procurement, production, expenses and
  products with totals rows and **authenticated CSV export**),
  **Settings** (admin-editable app settings with per-key typed controls, inline validation,
  dirty-tracking, a **Language** card (English / नेपाली), a **read-only mode for non-admins**, and
  an **Access & security** card with the shared change-password dialog),
  **Users** (**admin-only** account administration: filterable table with a "You" marker,
  create/edit dialog, soft Deactivate, self-lockout guards, **`RequireAdmin`** guard),
  **Audit** (**admin-only**, append-only trail — a filterable `DataTable` over `GET /audit-logs`
  with a **date-range control**, live **action** picker (`/audit-logs/actions`), **entity-type**
  and **actor** filters, free-text search, and a **slide-over detail panel** that renders the
  recorded `changes` payload as a *key/value* list, a *before → after diff*, or an honest
  "no field-level detail" note, plus the raw JSON),
  **Products** (valuation KPIs, catalogue table, **slide-over product panel** with recent
  movements, adjust-stock), **Customers** (list + create/edit + **slide-over panel**: balance,
  statement, invoices, receipts, inline record-payment), **Farmers** (list + create/edit +
  **slide-over panel**: balance, statement, collections, payouts, inline pay-farmer).
- **Built but only partly wired:** ~25 UI primitives, advanced `DataTable`, command palette
  (Ctrl+K, now **actually bound** — see FRONTEND-BUG-4), notification center (live alerts, unread
  state persisted, **E2E-covered**), sidebar/topbar/
  breadcrumbs, confirm dialog, API client with 401-refresh **and authenticated blob download**,
  React Query hooks, auth + prefs + settings contexts, milk/sale/payment/expense/batch/stock
  quick-entry forms.
- **Still not built:** **no placeholder routes remain**, route-level code-splitting is **done**, and
  every screen now has Playwright coverage. The remaining gaps are polish only: a direct test for
  the `DataTable`/`ConfirmDialog` primitives, the cmdk props question (**FRONTEND-BUG-1**), and
  backend hygiene (`ruff format`, `.env.example`, `docker-compose.yml`).

Requirement checklist (12 items from the brief): **#12 (design system)** done; **#11 (responsive)**
still unverified in a real browser (only Chromium desktop is exercised); the rest are built/wired
and now **covered by E2E on all 15 screens**. Details in `FRONTEND.md §5`.

---

## 3. Known bugs / errors (reproduced or exact)

### BUG-1 — backend seed crash — ✅ FIXED & VERIFIED this session
`backend/app/seed.py`: three `_clamp(planned, available)` calls passed one argument.
Now pass `raw_on_hand`. Repro/re-verify:
```bash
cd backend && source .venv/bin/activate
rm -f /tmp/opencode/ml_verify/dev.db*
DATABASE_URL="sqlite:////tmp/opencode/ml_verify/dev.db" SECRET_KEY=dev python -m alembic upgrade head
DATABASE_URL="sqlite:////tmp/opencode/ml_verify/dev.db" SECRET_KEY=dev python -m app.seed --reset
```
No test covers the seed → recommend a `@pytest.mark.slow` smoke test.

### FRONTEND-BUILD-1 — 22 TypeScript errors (2 files) — ✅ RESOLVED this session
Fixed until `npx tsc -b` reported **0 errors**:
- `src/app/router.tsx` **created** (was TS2307).
- `queries.ts`: `type Params = Record<string, QueryValue>`; stray `useCustomerOptions` **deleted**.
- Also fixed: `resources.ts` now imports `TokenResponse` from `@/lib/auth/session` (not
  `types.ts`); `interface MilkFilters` → `type MilkFilters` (index-signature constraint).
- Earlier: `dropdown-menu.tsx` stray `})`; `tsconfig.app.json` `baseUrl` removed (TS 6).

### FRONTEND-BUG-1 — `command-palette.tsx` uses unverified cmdk props 🟡
`Command.Dialog` is given `overlayClassName` / `contentClassName`; cmdk v1 may not
support them. Verify at compile/run; if unsupported, switch to `Command.Dialog` defaults or
Radix `Dialog` + `Command`.

### FRONTEND-BUG-2 — invalid Tailwind class `h-4.5` — ✅ FIXED (session 6)
`components/layout/sidebar.tsx` (BrandMark) used `h-4.5 w-4.5`, not a default Tailwind size
(silently ignored). Now `h-[1.125rem] w-[1.125rem]`.

### FRONTEND-BUG-4 — Ctrl+K advertised but not bound — ✅ FIXED (session 7)
`lib/hotkeys.ts` exports `useHotkey`, but **no component called it**: the topbar renders a
`Ctrl K` kbd hint and the brief lists the palette under Ctrl+K, yet pressing it did nothing (a
fake control). **Fix:** `command-palette.tsx` now calls
`useHotkey('mod+k', …, { allowInInput: true })` to toggle the palette (modifier combo → safe
while typing). Covered by an E2E spec that opens the palette with `Control+k`.

### FRONTEND-BUG-5 — CSV export needed an authenticated download — ✅ HANDLED (session 8)
The `/reports/export/*.csv` endpoints require a bearer token (they take `CurrentUser`), so a
plain `<a href="/api/v1/reports/export/…">` would 401 — and the Vite proxy does not add the
header. **Fix:** `lib/api/client.ts` gained `apiDownload(path, query)` (same
401→refresh→retry path as `apiRequest`, but returns a `Blob` + the server's
`Content-Disposition` filename), and `lib/download.ts::saveBlob` clicks a synthetic anchor on an
object URL. `ReportExportButton` wires the two together and toasts success/failure. Covered by a
Playwright spec that asserts a real `download` event and the server filename
(`expenses-<from>_<to>.csv`).

### FRONTEND-BUG-6 — Radix `Tabs.Content` + `forceMount` renders every pane visible — ✅ HANDLED (session 8)
To fetch each report once and switch tabs instantly, all six panes use `forceMount`. Radix then
sets `hidden={false}` on every pane, so all six render **on top of each other** unless hidden
explicitly. **Fix:** each `TabsContent` carries `className="data-[state=inactive]:hidden"`;
inactive panes are `display:none`, which also removes them from the accessibility tree (so the
E2E `[role=tabpanel][data-state=active]` locator resolves to exactly one pane).

### FRONTEND-BUG-7 — the Collections "Reversed" badge could never appear (dead UI) — ✅ FIXED (session 12)
`GET /milk-collections` takes **`include_reversed: bool = False`** and the Collections page never
passed it, so **reversed deliveries were silently invisible**. The table nevertheless renders a
`Status` column with a `Reversed` badge and a per-row `Reverse` button — i.e. a status the screen
could never display (the only way to see it was the audit trail). This contradicts the brief's
"no fake controls" rule, and it was inconsistent with **Expenses**, which already exposes a
*Show reversed* toggle for exactly the same API shape.
**Found by:** the new `e2e/collections.spec.ts` write path — it reversed its own collection and
then asserted the row showed `Reversed`, which failed with *element(s) not found*. The API default
was the cause, not the spec.
**Fix:** `collections-page.tsx` gained an `include_reversed` persistent filter (default `false`)
and a **Show reversed** checkbox next to the Shift filter, mirroring Expenses; `listParams` now
forwards `include_reversed: true` when ticked. No backend change.
**Verified:** the write-path spec now asserts the row is **hidden while the toggle is off** and
**visible + badged `Reversed` while it is on**. Full suite → **63/63**.

### E2E-BUG-1 — production spec pinned an editable demo-product name — ✅ FIXED (session 9)
`e2e/production.spec.ts` selected its output product with
`getByRole('option', { name: /Fresh Curd/ })`. Demo product names are **editable in the running
workspace**, and the dev DB's product row had been renamed (`Fresh Curd (1 kg)` → `Curd (1kg)` in
`products.id=3`; see the drift note below), so the option no longer matched and the write spec
timed out at 30 s with `waiting for getByRole('option', …)`.
**Fix:** the spec now takes **the first option the picker offers** (finished goods sort first) —
the test only asserts "a draft batch is created and can be reversed", so the specific product is
irrelevant. The raw-material input still matches `/Raw Milk/`. Self-cleaning behaviour unchanged.
**Verified:** `npx playwright test e2e/production.spec.ts` → **5/5**; full suite → **32/32**.

### E2E-BUG-2 — Reports KPI spec raced the P&L table (ambiguous locator) — ✅ FIXED (session 10)
`e2e/reports.spec.ts` asserted KPI labels **page-wide**:
`panel.getByText('Net profit', { exact: true })`. The `PnlTable` reuses those exact words as its
own row labels, so as soon as the P&L response landed the locator resolved to **2 elements** and
Playwright failed with a *strict mode violation*:

```
Error: strict mode violation: … getByText('Net profit', { exact: true }) resolved to 2 elements:
    1) <p …>Net profit</p>                       (the KPI card label)
    2) <span …>Net profit</span>                 (aka getByTestId('pnl-net'))
```

The spec therefore **passed only when it won the race** against the P&L fetch — which is why it
passed in isolation every time and failed intermittently inside the full serial suite (observed
twice, in sessions 9 and 10).
**Fix:** the KPI grid in `overview-tab.tsx` now carries `data-testid="kpi-cards"`, and the spec
scopes its label assertions to it (`panel.getByTestId('kpi-cards').getByText(…)`). `Revenue` and
`Gross profit` were ambiguous for the same reason and are now covered too.
**Verified:** `npx playwright test e2e/reports.spec.ts` → 4/4; full suite → **38/38**.

### Noted backend facts — Audit (session 11)
Pinned by live probes against `GET /audit-logs` (read-only; the trail is append-only):
- **`GET /audit-logs` is admin-only** and paginated (`Page[AuditLogOut]`), ordered **`id desc`**
  (newest first). Filters: `date_from`, `date_to`, `action`, `entity_type`, `actor_id`, and `q`
  (which searches **summary, actor email and entity id** — *not* `ip_address`).
- **`GET /audit-logs/actions`** returns the **distinct actions present in the data** (25 today,
  e.g. `sale.create`, `user.deactivate`). The screen drives its Action filter from this endpoint,
  so the list can never drift from the rows.
- **There is no `/audit-logs/entity-types` endpoint.** `entity_type` values were enumerated from
  the data instead; the complete set is **11**: `user`, `customer`, `sale`, `payment`, `farmer`,
  `farmer_payment`, `milk_collection`, `production_batch`, `expense`, `product`, `app_setting`.
  A naive "derive the entity from the action prefix" would be **wrong**: `setting.update` logs
  `app_setting`, and `auth.login` logs `user`. The UI ships the verified list, grouped by area,
  and documents it in source.
- **`changes` has three shapes** (`app/services/audit.py`), all handled by
  `features/audit/changes.ts`:
  1. **event payload** — flat keys (`sale.create`, `inventory.adjust`, `sale.reverse`, …);
  2. **snapshot diff** — `{before: {...}, after: {...}}` (`product.update` sends *every* field);
  3. **scalar diff** — `{before: "…", after: "…"}` (used by `setting.update`).
  A `*.update` diff may be **partial** (`customer.update` sends only the touched flags) or a full
  snapshot, so the panel shows the **changed keys only** and reports how many were unchanged.
- `actor_id` is nullable (`ON DELETE SET NULL`), so the UI renders **"System"** when the actor is
  gone; `changes` is nullable (`auth.login` has none) and renders an explicit "no field-level
  detail" note rather than an empty box.

### Tooling gotcha — deleting a module while the Vite dev server is running (session 11)
Deleting `src/features/misc/placeholder-page.tsx` while Vite was live left the **dev server's
module graph stale**: every page load still requested
`/src/features/misc/placeholder-page.tsx` → **404**, so the SPA never mounted and **all 5 new
Playwright specs failed at the login screen** (looked like a product break, was not).
`npx tsc -b` and `curl` of the *other* modules were both clean, which is what made it confusing.
**Diagnosis:** a throwaway Playwright script that logs `page.on('response')` + `pageerror` and
dumps `body.innerText` — the body was empty and the 404 named the deleted file.
**Fix / rule:** after deleting a module, **restart the dev server** (`pkill -f "[v]ite"` then
`npm run dev`); do not trust a hot-reloaded graph that once imported the removed file.

### Noted backend business rules — Users (session 10)
Surfaced while building Users; the UI mirrors all of them and the E2E spec pins the first two.
- **You cannot deactivate your own account** — `DELETE /users/{id}` on yourself → **409 conflict**
  ("you cannot deactivate your own account"). The row therefore shows no Deactivate button for the
  signed-in account, and the edit dialog locks the Active switch (with a hint).
- **Email is immutable** — `UserUpdate` has no `email` field, so the edit dialog renders it
  disabled. Duplicate email on create → **409 conflict** ("a user with email … already exists"),
  surfaced as a form-level alert.
- **`/users` is admin-only** — staff get **403** on `GET /users`; the nav hides the link *and* the
  new `RequireAdmin` guard renders an "Administrators only" panel instead of a raw error.
- **Inactive accounts cannot sign in** — `POST /auth/login` → **401** "This account has been
  deactivated" (verified against a deactivated throwaway account), which is what the UI copy claims.
- **Extra client-side guard (not an API rule):** the API would happily let the **last admin demote
  themselves**, which permanently locks the workspace out of every admin function. The edit dialog
  therefore disables the role selector for your own account. Deliberate, documented, and a
  *stricter* rule than the API — not a hidden failure.

### Observation (session 9) — demo product names were renamed *outside* this workstream
`GET /products` on the dev DB (`backend/dev.db`) returns names that differ from
`backend/app/seed.py`:

| id | `seed.py` | dev DB now |
|---|---|---|
| 2 | `Full Cream Milk` | `Full Cream Milk (buffalo)` |
| 3 | `Fresh Curd (1 kg)` | `Curd (1kg)` |
| 5 | `Desi Ghee (1 kg)` | `Ghee {(1kg)` |

`GET /audit-logs` shows four `product.update` rows at **04:15–04:17**, i.e. *before* this session's
first write (04:24). They were **not** caused by any command run here (nothing in this session
called `PUT /products/…`). They look like manual edits in a browser. **No data was reset or
overwritten** — treat them as workspace/user state. `python -m app.seed --reset` would restore the
seeded names (it re-creates rows), but that discards any real workspace edits, so it was **not**
run. Impact: only the E2E-BUG-1 spec above; the app itself is unaffected.

### Noted backend business rules (not bugs — the UI must honour them)
Surfaced while building Directory; both are covered by E2E specs.
- **Deactivating a customer with an outstanding balance is refused** —
  `DELETE /customers/{id}` returns **`409 conflict`** ("… still owes 60.00; settle the balance
  first") while `balance_due > 0`. Farmers have **no** such guard.
- **A farmer payout cannot exceed the payable balance** — `POST /farmers/{id}/payments` returns
  **422**; the pay-farmer form mirrors this client-side.

### FRONTEND-BUG-3 — "sign in request is failing" when the backend is unreachable — ✅ FIXED + TESTED
**Reported by the user; reproduced this session.** The login request itself is *correct* — the
backend returns a token when it is running (verified with `curl` through the Vite proxy). The
failure was simply that **the backend was not reachable**, and the app reported it
misleadingly:

| Backend | `POST /api/v1/auth/login` through the Vite proxy | Message shown in the UI |
|---|---|---|
| **down** | `502 Bad Gateway`, **empty body** | generic `Request failed (502)` / "Sign-in failed. Check your email and password." |
| up | `200` + tokens | sign-in succeeds |

Because the proxy's 502 has no JSON `detail`, `apiRequest` fell back to a bare status string.
**Fix:** `src/lib/api/client.ts` now maps `502/503/504` (and genuine network failures) to an
actionable message — *"Cannot reach the API server. Make sure the backend is running on
http://127.0.0.1:8010 and that DATABASE_URL is set."* Regression test:
`src/lib/api/client.test.ts` (2 cases).

**Most likely trigger for the user:** the backend was started **without `DATABASE_URL`**, so it
defaulted to PostgreSQL (`localhost:5432`), failed to connect, and never came up. Always export
`DATABASE_URL` (see reverse-run steps in `PLAN.md` / `FRONTEND.md §9`).

**Contributing trap — stale dev server on port 5173.** A `vite` process left over from the
previous session (`node .../vite`, no args) still held `[::1]:5173`, so a fresh `npm run dev`
**silently bound to 5174** ("Port 5173 is in use, trying another one..."). Opening
`http://localhost:5173` then talks to the *old* server. Always open the `Local:` URL Vite
prints, or free the port first:
```bash
pkill -f "[v]ite"        # bracket trick keeps the calling shell alive
```
(Note: in this environment `localhost` resolves to `::1`.)

### BUG-4 — `SaleItem.product_name` / `product_unit` were always `null` — ✅ FIXED & VERIFIED
`GET /sales/{id}` and `POST /sales` returned line items with `product_name: null` and
`product_unit: null`, so any UI showing invoice lines could only render `#<id>`.
**Cause:** `app/api/v1/endpoints/sales.py::decorate()` populated `customer_name` and
`gross_profit` but never the item fields. The ORM stores only `product_id`, so
`SaleOut.model_validate()` left the schema defaults (`None`). `production.py` already did this
correctly (`item_out.product_name = item.product.name`).
**Fix:** `decorate()` now zips `out.items` with `sale.items` and copies `product.name` and
`product.unit.value` (the `product` relationship is `lazy="joined"` → no extra queries).
**Verified:** `POST /api/v1/sales` → items `[('Full Cream Milk', 'liter', '1.000', '62.00')]`;
`pytest -q` → 72 passed; `ruff check` clean.
*Frontend already fell back safely (`item.product_name ?? '#'+id`), so this was a data-quality
bug, not a crash.*

### BUG-5 (backend) — reads could return stale data after a write — ✅ FIXED & VERIFIED 🟢
While probing the sales/payments APIs, a just-written row was repeatedly invisible to the
*immediately following* request — in a way no filter could explain:

| Observation | Result |
|---|---|
| create a payment, then `GET /sales/{id}` at once | `amount_paid` still the **pre-write** value |
| the same probe run 8× with **no delay** | **8/8 stale** |
| the same probe with a **0.75 s** pause | always correct |
| a **direct `sqlite3` read** right after the API reply | showed the **pre-commit** row |

**Root cause (confirmed empirically):** `app/db/session.py::get_db()` committed in the
dependency **teardown**, and FastAPI (0.121) runs `yield`-dependency teardown **after** the
response has been sent. So a client could read — and a crash could *lose* — a write it had
already been told succeeded. This is **database-agnostic** (PostgreSQL is equally affected);
it had nothing to do with SQLite or WAL.

**Fix:** a new `DBSessionMiddleware` (pure ASGI, `app/db/session.py`) owns one session per
`/api/v1` request via a `ContextVar` and commits it in the `http.response.start` hook — i.e.
**before any bytes are sent** — rolling back whenever the status is ≥ 400. `get_db()` now just
yields that session (with a private-session fallback outside a request).

**Verified:** the identical probe now reports **0/8 stale** (the first direct `sqlite3` read
after the POST already shows the committed values); a rejected write (422) left **no partial
row**; `pytest -q` → **72 passed**; `ruff check app` → clean.

### BUG-2 (backend, minor, from inspection) — malformed `sub` can 500
`app/api/deps.py:42` & `endpoints/auth.py:89` do `int(payload["sub"])` → `ValueError` → 500
instead of 401. Not reproduced.

### BUG-3 (backend, minor, from inspection) — bcrypt truncates at 72 bytes
`app/core/security.py:16`; no user-facing guard. Not reproduced.

### Backend quirk to code against (not a bug, but misleading docs)
API serialises `Decimal` as **JSON strings** (`"64.50"`). `app/main.py` docstring claiming
"string-free decimal" is **wrong**. Frontend types correctly use `string`.

---

## 4. Test & verification results (exact)

```
BACKEND (session 1; seed edit is session 2):
  pytest -o addopts="" -p no:cacheprovider  →  72 passed, 11 warnings in 115.97s
  ruff check app tests                       →  All checks passed!
  ruff format --check app tests              →  51 would be reformatted, 24 already formatted
  alembic upgrade head (fresh sqlite)        →  upgrade -> d21a164df39b
  live API smoke                             →  all HTTP 200

SESSION 2:
  npm create vite (react-ts)                 →  scaffolded (React 19, Vite 8, TS 6)
  npm install (+react-table pinned to v8)    →  ok
  python -m app.seed --reset (fresh dev.db)  →  SUCCESS (600/35/268/55/22)
  npx tsc -b                                 →  ✅ 0 errors
  npm run build                              →  ✅ success (2424 modules; js 719 kB / gzip 220 kB)
  npx vitest run                             →  ✅ 3 files, 7 tests passed
  npx playwright test                        →  ⬜ not run yet (no browsers installed / no specs)
  live login via Vite proxy                  →  ✅ token issued; /auth/me = admin
  GET /dashboard via Vite proxy              →  ✅ real data (233.6 L, ₹13,683.40 sales, ₹4,220.73 GP)

SESSION 3 (Sales feature):
  npx tsc -b                                 →  ✅ 0 errors
  npm run build                              →  ✅ success (js 743 kB / gzip 224.6 kB; chunk-size warning only)
  npx vitest run                             →  ✅ 3 files, 7 tests passed
  pytest -q (backend, after BUG-4 fix)       →  ✅ exit 0 (72 tests, 72 progress dots)
  ruff check app/api/v1/endpoints/sales.py   →  ✅ All checks passed!
  POST /api/v1/sales (live, via API)         →  ✅ 201; subtotal 292.00, discount 10.00, total 282.00,
                                                 paid 50.00, balance 232.00, cogs 231.70, GP 50.30
  GET  /api/v1/sales/{id}                    →  ✅ items with server-resolved unit_price + line_total
  POST /api/v1/sales/{id}/reverse             →  ✅ status→reversed, reason persisted
  GET  /api/v1/sales?q=<invoice>             →  ✅ 1 match   (search works)
  GET  /api/v1/sales?unpaid_only=true        →  ✅ 106 unpaid (excludes reversed)
  GET  /api/v1/sales?sale_type=credit&status=posted → ✅ 105 matching
  POST /api/v1/sales (insufficient stock)    →  ✅ 409 {"code":"insufficient_stock","details":{…}}
  BUG-4 re-verify                            →  ✅ items now [('Full Cream Milk','liter','1.000','62.00')]
  Test data cleanup                          →  ✅ every probe invoice reversed (status=reversed)

SESSION 3b (Payments feature + BUG-5 fix):
  POST /api/v1/payments (allocated, sale_id) →  ✅ 201 receipt with invoice_number; sale amount_paid
                                                 recalculated (62 → 31 → back to 62 on reversal)
  POST /api/v1/payments (on account)         →  ✅ 201, invoice_number = null
  GET  /api/v1/payments?include_reversed     →  ✅ posted 218 vs 239 incl. reversed (21 reversed)
  GET  /api/v1/payments?q=<receipt>          →  ✅ 1 posted → 0 after reversal → 1 with include_reversed
  BUG-5 race probe, BEFORE fix (no delay)    →  ❌ 8/8 stale (direct sqlite3 read = pre-commit row)
  BUG-5 race probe, AFTER fix (no delay)     →  ✅ 0/8 stale (direct sqlite3 read already committed)
  Write rejected with 422                    →  ✅ no partial row persisted (rollback verified)
  Milk collection write → immediate read     →  ✅ correct amount on first read
  pytest -q (backend)                        →  ✅ exit 0 (72 tests)
  ruff check app                             →  ✅ All checks passed!
  npx tsc -b --force                         →  ✅ 0 errors
  npx vitest run                             →  ✅ 3 files, 7 tests passed
  npm run build                              →  ✅ success (chunk-size warning only)

SESSION 4 (Production feature):
  npx tsc -b --force                         →  ✅ 0 errors
  npx vitest run                             →  ✅ 3 files, 7 tests passed
  npm run build                              →  ✅ success (2434 modules; js 771.7 kB / gzip 229.1 kB)
  POST /production-batches?complete=false    →  ✅ 201 draft; stock UNCHANGED while draft
  POST /production-batches/{id}/complete     →  ✅ completed; input 21.628→20.628 (−1.000),
                                                 output 20.748→21.248 (+0.500); input re-priced at
                                                 actual avg cost 41.38; total 42.38; unit 84.76; yield 50%
  POST /production-batches/{id}/reverse      →  ✅ reversed; stock restored to 21.628 / 20.748
  POST /production-batches (output==input)   →  ✅ 422 "output product cannot also be an input"
  GET  /production-batches?status=draft      →  ✅ probe excluded after reversal (0 drafts)
  GET  /production-batches?status=completed  →  ✅ 35   ·   ?output_product_id=2 → 1
  Vite module transform (3 new files)        →  ✅ HTTP 200 (modules resolve)
  npx playwright test (new, Production)      →  ✅ **5 passed** in Chromium: list + filters,
                                                 search → 1 row → empty state, slide-over detail,
                                                 client validation without writing, and
                                                 create-draft → reverse (write path, self-cleaning)

SESSION 5 (Inventory feature):
  npx tsc -b --force                         →  ✅ 0 errors
  npx vitest run                             →  ✅ 3 files, 7 tests passed
  npm run build                              →  ✅ success (2440 modules; js 793.5 kB / gzip 233.1 kB)
  GET  /inventory/summary                    →  ✅ stock_value 2376.70 · 7 products · 5 low stock
                                                 (+ by_category breakdown)
  GET  /inventory?page_size=3                →  ✅ stock rows with unit, avg cost, value, low flag
  GET  /inventory/movements                  →  ✅ 1288 movements, newest first, running balance
  POST /products/1/adjust (spoilage −1.0)    →  ✅ 201; balance_after 20.628; on_hand 21.628→20.628
  POST /products/1/adjust (adjustment +1.0)  →  ✅ 201; balance_after 21.628; stock RESTORED
  POST /products/1/adjust (delta 0)          →  ✅ 422 "quantity_delta must not be zero"
  POST /products/1/adjust (purchase, −1)     →  ✅ 422 "use spoilage or a negative adjustment…"
  POST /products/1/adjust (type=sale)        →  ✅ 422 "movement type must be one of …"
  POST /products/1/adjust (reason "no")      →  ✅ 422 "reason: String should have at least 3 characters"
  GET  /inventory?low_stock_only / include_zero / category →  ✅ 5 / 5 / 1
  npx playwright test (+5, Inventory)        →  ✅ **10 passed** total in Chromium; the inventory
                                                 write spec records spoilage −1 then compensates
                                                 with +1 so stock ends unchanged

SESSION 6 (Directory: Products + Customers + Farmers):
  npx tsc -b                                 →  ✅ 0 errors (twice; one unused import caught)
  npm run lint                               →  ✅ no errors, no new warnings
  npx vitest run                             →  ✅ 4 files, 10 tests passed
  npm run build                              →  ✅ success (2454 modules; js 861.43 kB / gzip 245.62 kB)
  GET /customers/3/balance                   →  ✅ invoiced 35473.80 · paid 12267.81 · balance 23205.99
                                                 · credit_available 36794.01 · is_over_limit false
  GET /customers/3/statement                 →  ✅ keys [customer, opening, closing, lines, totals];
                                                 75 lines (opening + invoices + receipts)
  GET /farmers/10/balance                    →  ✅ liters 724.300 · amount 30420.60 · paid 22815.45
                                                 · payable 7605.15
  GET /farmers/10/statement                  →  ✅ keys [farmer, lines, closing_balance]; 63 lines
  DELETE /customers/7 (has balance)          →  ✅ 409 conflict "… still owes 60.00; settle first"
  npx playwright test directory.spec.ts      →  ✅ **8/8**: products KPIs + create/validate/deactivate;
                                                 customer panel + tabs; payment + 409 refusal + settle
                                                 + deactivate; `?focus=` deep link; farmer panel +
                                                 collections; pay-farmer over-balance rejection
  npx playwright test (all suites)           →  ✅ **18/18** in Chromium (Production + Inventory + Directory)

SESSION 7 (Expenses + Ctrl+K fix):
  live probe /expenses/categories            →  ✅ 10 categories; /expenses (last 30d) 20 rows
  live probe /reports/expenses               →  ✅ 4 category rows (entries + amount)
  npx tsc -b --force                         →  ✅ 0 errors
  npm run lint                               →  ✅ no errors, no new warnings
  npx vitest run                             →  ✅ 5 files, 13 tests passed
  npm run build                              →  ✅ success (2460 modules; js 877.74 kB / gzip 248.53 kB)
  npx playwright test expenses.spec.ts       →  ✅ **4/4**: KPIs + filters; form validation; record →
                                                 open slide-over → admin reverse; Ctrl+K quick entry
  npx playwright test (all suites)           →  ✅ **22/22** in Chromium (+ Production + Inventory + Directory)

SESSION 8 (Reports + authenticated CSV export):
  live probe /reports/summary (30d)          →  ✅ revenue ₹4,39,588.00 · COGS ₹3,05,317.70 ·
                                                 gross ₹1,34,270.30 · expenses ₹72,498.49 ·
                                                 net ₹61,771.81 · milk 6934.900 L · 34 batches
  live probe /reports/profit                 →  ✅ gross margin 30.54% · net margin 14.05%;
                                                 4 expense categories; revenue_by_product[]
  live probe row counts (30d)                →  ✅ collections 291 · sales 30 · production 34 ·
                                                 expenses 4 · product-breakdown 6
  live probe CSV export                      →  ✅ text/csv + Content-Disposition
                                                 expenses/sales-<from>_<to>.csv
  npx tsc -b --force                         →  ✅ 0 errors
  npm run lint                               →  ✅ 0 errors (2 new warnings, both the known
                                                 react-compiler "incompatible library" class)
  npx vitest run                             →  ✅ 6 files, 17 tests passed (PnlTable ×4)
  npm run build                              →  ✅ success (2469 modules; js 902.76 kB / gzip 254.38 kB)
  npx playwright test reports.spec.ts        →  ✅ **4/4**: overview KPIs + P&L + range control;
                                                 every tab has rows + a totals row + enabled export;
                                                 out-of-range window → empty state + disabled export;
                                                 authenticated CSV download (real download event)
  npx playwright test (all suites)           →  ✅ **26/26** in Chromium

SESSION 9 (Settings + shared change-password dialog):
  live probe GET /settings                   →  ✅ 6 keys: business_name, currency,
                                                 default_milk_rate, fiscal_year_start_month,
                                                 low_stock_alerts, raw_milk_product_sku
  live probe PUT /settings/business_name     →  ✅ 200 SettingOut; round-trip restore verified
  npx tsc -b --force                         →  ✅ 0 errors
  npm run lint                               →  ✅ 0 errors (1 warning **moved**, not added:
                                                 `react(set-state-in-effect)` followed the dialog
                                                 from `user-menu.tsx` → `change-password-dialog.tsx`)
  npx vitest run                             →  ✅ 7 files, 24 tests passed
                                                 (SettingsForm ×7: render / clean-state /
                                                 only-changed-keys / inline errors block save /
                                                 stale-SKU flag / read-only for staff / reset)
  npm run build                              →  ✅ success (2470 modules; js 912.29 kB / gzip 257.29 kB)
  npx playwright test settings.spec.ts       →  ✅ **6/6**: groups + controls + account details;
                                                 invalid value → inline error, no write; raw-milk
                                                 picker lists the catalogue; save → persists across a
                                                 full reload → restore; change-password dialog
                                                 validates (short + mismatch) without writing;
                                                 **staff see it read-only**
  npx playwright test e2e/production.spec.ts →  ✅ 5/5 after E2E-BUG-1 fix
  DB left pristine after the write spec      →  ✅ all 6 settings identical to their seed values;
                                                 audit-log `setting.update` shows the
                                                 ZZ-QA → MilkLedger Dairy restore pair
  npx playwright test (all suites)           →  ✅ **32/32** in Chromium

SESSION 10 (Users + reusable admin guard):
  live probe GET /users                      →  ✅ 2 accounts (admin id=1, staff id=2) with role,
                                                 is_active, last_login_at, created_at
  live probe GET /users?role=staff&is_active=true → ✅ 1 (filters work)
  live probe GET /users?q=counter            →  ✅ 1 (search covers name + email)
  live probe POST /users (password "short")  →  ✅ 422, nothing written
  live probe POST /users (duplicate email)   →  ✅ 409 conflict, nothing written
  live probe DELETE /users/1 (self)          →  ✅ 409 "you cannot deactivate your own account"
  live probe DELETE /users/999               →  ✅ 404
  live probe GET /users as staff             →  ✅ 403 (admin-only)
  live probe login as a DEACTIVATED account  →  ✅ 401 "This account has been deactivated"
  npx tsc -b --force                         →  ✅ 0 errors
  npm run lint                               →  ✅ 0 errors (15 warnings — none new)
  npx vitest run                             →  ✅ 8 files, 30 tests passed
                                                 (UserForm ×6: validation blocks submit;
                                                 create normalises the email; mismatched
                                                 passwords + API error surface; email locked and
                                                 password omitted on edit; your own role/status
                                                 locked; other users editable)
  npm run build                              →  ✅ success (2478 modules; js 923.03 kB / gzip 259.80 kB)
  npx playwright test users.spec.ts          →  ✅ **6/6**: listing + "You" marker; role filter +
                                                 search; self-protection (no Deactivate, locked
                                                 role/switch); create-form validation + a real 409
                                                 duplicate-email alert with no write; create →
                                                 promote → demote → deactivate (soft); staff get
                                                 "Administrators only" and no nav link
  E2E-BUG-2 found here (full-suite run)      →  ✅ root-caused and fixed (reports KPI spec raced
                                                 the P&L table; see §3)
  DB after the write spec                    →  ✅ the 2 real accounts untouched and active; each
                                                 run leaves one inactive `ZZ-QA …` **staff** account
                                                 (no hard delete exists in the API)
  npx playwright test (all suites)           →  ✅ **38/38** in Chromium (and again, isolated 4/4
                                                 reports + 6/6 users after the E2E-BUG-2 fix)

SESSION 11 (Audit — the last placeholder; plus a shared date-range control):
  live probe /audit-logs/actions             →  ✅ 25 distinct actions
  live probe /audit-logs                     →  ✅ page envelope, id desc, 1738+ rows;
                                                 fields id/actor_email/action/entity_type/
                                                 entity_id/summary/changes/ip_address/created_at
  live probe entity_type distribution        →  ✅ 11 distinct types (setting.update → app_setting
                                                 and auth.login → user, so the filter is NOT derived
                                                 from the action prefix)
  live probe `changes` shapes                →  ✅ 3 shapes: flat event payload; snapshot diff
                                                 {before,after} (product.update = all fields);
                                                 scalar diff (setting.update)
  live probe q search                        →  ✅ searches summary + actor email + entity id
  DB drift noticed mid-session               →  ✅ a `rajeev@milkledger.app` **staff** account
                                                 appeared (id 8, 05:14 UTC) plus an
                                                 `inventory.adjust` — i.e. **the workspace was in
                                                 active use while this session ran**. Nothing of the
                                                 user's was modified; the E2E assertions were
                                                 deliberately re-scoped to tolerate a concurrent
                                                 writer (never "assert this test is the only one")
  npx tsc -b --force                         →  ✅ 0 errors
  npm run lint                               →  ✅ 0 errors (15 warnings, none new — the one new
                                                 warning my sheet introduced, `react(static-components)`,
                                                 was fixed by passing the icon as a prop like the
                                                 sidebar does)
  npx vitest run                             →  ✅ 10 files, 46 tests passed
                                                 (changes ×10 — real payloads: null/empty, flat event,
                                                 scalar diff, partial diff, full-snapshot diff, one-sided
                                                 field, no-op diff, unknown-key label, formatting;
                                                 AuditDetailSheet ×6 — sign-in with no payload, flat
                                                 event, scalar diff, snapshot diff, null actor, unmapped
                                                 action code)
  npm run build                              →  ✅ success (2482 modules; js 937.50 kB / gzip 263.00 kB;
                                                 css 39.75 kB / gzip 8.11 kB)
  npx playwright test audit.spec.ts          →  ✅ **5/5**: listing (readable labels, entity labels,
                                                 real pager); action/entity/search filters asserted against
                                                 **every visible row** + Clear filters; detail panel for an
                                                 event with no payload; a **real before/after diff** the spec
                                                 itself creates (changes the business name, asserts
                                                 "What changed", then **restores it** and proves the
                                                 restore with a reload); staff get "Administrators only"
                                                 and no nav link
  workspace left as found                    →  ✅ business_name back to its original value, 0 ZZ-QA
                                                 values in settings, the 3 seeded real accounts active;
                                                 the 2 `setting.update` rows each run adds are
                                                 **immutable by design** (that is the point of the trail)
  npx playwright test (all suites)           →  ✅ **43/43** in Chromium
  refactor verified before building          →  ✅ the shared date-range extraction was proven
                                                 non-regressive first: 30 unit tests + 4/4 reports specs
```

### Session 12 — code-splitting, full E2E coverage, `include_reversed` fix

```
  npx tsc -b --force                         →  ✅ **0 errors**
  npm run lint                               →  ✅ 0 errors, **15 warnings (none new)** — e2e/ is linted
                                                 too and is clean
  npm run build                              →  ✅ success, **no chunk-size warning** (2484 modules;
                                                 entry js 357.67 kB / gzip 111.26 kB; css 39.87 kB /
                                                 gzip 8.13 kB). Login first paint **496.24 kB** raw /
                                                 ~157 kB gzip = entry 357.67 + its only static import
                                                 `button` 138.57 kB — vs **937.50 kB / 263.00 kB**
                                                 before any splitting
  npx vitest run                             →  ✅ **46 tests pass** (10 files) — untouched by this work
  npx playwright test (all suites)           →  ✅ **63/63** in Chromium, ~5 min, now covering all
                                                 15 screens (adds login, dashboard, collections,
                                                 sales, notifications).
                                                 Re-run green after EACH structural change: (1) lazy
                                                 routes, (2) lazy shell, (3) the Collections filter fix
  lazy routes                                →  ✅ all 14 non-login screens on demand via
                                                 app/lazy-page.tsx + <Suspense> in AppLayout
  lazy authenticated shell                   →  ✅ AppLayout itself deferred (route-level Suspense);
                                                 /login no longer ships sidebar/palette/quick-entry
  e2e/collections.spec.ts (5 specs)          →  ✅ summary + toolbar; shift filter asserted against
                                                 **every visible row**; search + empty state; form
                                                 validates with no write; **write path** (POST 201 →
                                                 unique 7.777 L row → reverse → hidden by default →
                                                 visible with "Show reversed")
  e2e/sales.spec.ts (5 specs)                →  ✅ table + toolbar; slide-over columns + summary terms;
                                                 status + unpaid-only filters (positive AND negative);
                                                 form defaults + validation with no write; **write path**
                                                 (identifies its own invoice from the POST response,
                                                 proves identity via the note in the sheet, then reverses)
  e2e/login.spec.ts (5 specs)                →  ✅ demo fill → dashboard + account menu; wrong password
                                                 shows the API message and creates no session; session
                                                 survives reload then drops on sign-out; empty form
                                                 blocked by native validation; staff sees no admin nav
  e2e/dashboard.spec.ts (3 specs)            →  ✅ 6 KPIs + computed hints; each panel
                                                 scoped by its own card title and shows rows or its
                                                 named empty state; panel shortcuts navigate
  e2e/notifications.spec.ts (2 specs)        →  ✅ notification center: real derived alerts + real
                                                 unread count; every alert deep-links to one of the
                                                 four screens behind it; "Mark all read" clears the
                                                 badge and survives a reload (assertions written
                                                 against behaviour, not a fixed alert list)
  backend/.gitignore                         →  ✅ created; `git ls-files --others --exclude-standard`
                                                 → 255 files, **0** `*.db` / `*.pyc`
  workspace left as found                    →  ✅ `business_name` still the user's `panchamrit Dudh
                                                 Dairy`; 0 ZZ-QA values in settings. New leftovers are
                                                 immutable by design: 2 reversed collections (7.777 L,
                                                 reason "E2E cleanup") and 3 reversed ZZ-QA invoices
                                                 (one per suite run). A concurrent write by the user
                                                 (collection id 608, `Kavita Sharma`, 100 L) was left alone

SESSION 14 (Daily Delivery Register):
  pytest tests/test_deliveries.py            →  ✅ 22 passed (and 94 total; exit 0)
  ruff check app tests alembic               →  ✅ All checks passed!
  alembic upgrade head (scratch DB)          →  ✅ c08d01047fb5 (head); `alembic check` clean
  npx tsc -b                                 →  ✅ 0 errors
  npm run lint                               →  ✅ 0 errors (new set-state-in-effect warnings only)
  npx vitest run                             →  ✅ 11 files, 55 tests passed (9 new)
  npx playwright test                        →  ✅ 65/65 (2 new delivery specs; audit spec updated
                                                 for the two new entity types)
  live read-only register pass               →  ✅ 5 rows pre-filled 128 L / ₹15,360; 35→40 = 133 L;
                                                 skip 8 L = 125 L; draft survived reload; review +
                                                 management + set-usual dialogs opened, no writes
  live confirm + correction (2026-10-22)     →  ✅ 129 L confirmed → admin 36→37 L with a reason →
                                                 130 L / ₹15,600, `correction_count = 1`, read-only
                                                 inputs, audit rows for `delivery.confirm` and
                                                 `delivery.correct`

SESSION 15 (multi-product deliveries):
  pytest -q                                  →  ✅ 104 passed (32 in test_deliveries.py)
  ruff check app tests alembic               →  ✅ All checks passed!
  alembic upgrade head (scratch copy)        →  ✅ c08d01047fb5 → 4cd20d667592; `alembic check` clean;
                                                 old profile/item rows backfilled with product_id
  alembic downgrade c08d01047fb5             →  ✅ old unique constraints and columns restored
                                                 (only fails, loudly, if data already has multiple
                                                 products per customer/register)
  npx tsc --noEmit                           →  ✅ 0 errors
  npx vitest run                             →  ✅ 11 files, 61 tests passed (15 delivery-utils)
  npx playwright test                        →  ✅ 66/66 (1 new read-only extra-product spec)
  live DB migration                          →  ✅ backup `/tmp/opencode/dev.db.pre-multiproduct.bak`;
                                                 4cd20d667592 applied; preview returns product
                                                 fields + multiple rows per customer
  live demo profiles (audited API calls)     →  ✅ Hotel Blue Lagoon curd 5 kg (morning), City Sweets
                                                 paneer 2 kg (morning), Greenfield Hostel curd 4 kg
                                                 (evening); no register confirmed
```

SESSION 16 (language switch + UI simplification):
  npx tsc --noEmit                            →  ✅ 0 errors
  npm run build                               →  ✅ success (2491 modules; entry 358.01 kB / gzip 111.30 kB)
  npm run test                                →  ✅ 63 passed (12 files; +2 i18n tests)
  npm run lint                                →  ✅ 0 errors (existing warnings only)
  npx playwright test                         →  ✅ **67/67** (new language switch/persistence spec)
  backend pytest -q                           →  ✅ 104 passed
  ruff check app tests                        →  ✅ All checks passed!
  live Nepali pass                            →  ✅ nav, page titles, dashboard KPIs, delivery register,
                                                 settings and dialogs switch; choice survives reload
  English regression pass                     →  ✅ full 67-spec suite green with the default language
```

---

## 5. Untracked / preservation check

- **The last delivery work is committed (`802131c`) and pushed.** The working tree now contains the
  **uncommitted session-16 language/simplification work** (language provider/dictionary, preference,
  controls, translated pages, tests, docs) plus one file deliberately left untracked
  (`scripts/package-lock.json` — see §0). `git ls-files` → **275 tracked files**.
- **Ignore coverage correct:** **no** `*.db`, `*.pyc` or `__pycache__` is tracked — the 1.7 MB
  workspace database and all bytecode are excluded (see §0). `git status --ignored --short` lists
  exactly the expected set: `backend/{.venv,.pytest_cache,.ruff_cache,dev.db,dev.db-shm,dev.db-wal}`
  plus every `__pycache__/`, and `frontend/{node_modules,dist}`. (`frontend/test-results/` and
  `frontend/playwright-report/` do not exist right now — they were cleared after the final run.)
- Whole tree re-inventoried in session 12: all expected backend + frontend sources present; the
  only deletions remain the two justified dead-code removals from session 11 (§0); **no stray**
  `*.bak/*.tmp/*.orig/*~` in the repo. Playwright's `frontend/test-results/` and
  `playwright-report/` were cleared after the final run (both are ignored anyway).
- Frontend scratch/verify data lives in `/tmp/opencode/` (safe to delete) and the scratch
  DB at `/tmp/opencode/ml_verify/` (not part of the project).
- Nothing needs rescuing; nothing should be deleted.

---

## 6. Files & docs

| Path | Purpose |
|---|---|
| `docs/PLAN.md` | Living plan w/ actual per-step status |
| `docs/PROGRESS.md` | This file |
| `docs/FRONTEND.md` | Frontend architecture, file inventory, errors, resume steps |
| `docs/RUNNING.md` | Verified fresh-system runbook + troubleshooting |
| `docs/ACTION_LOG.md` | Append-only log of every action (all sessions) |
| `IMPLEMENTATION_PLAN.md` | Original spec (kept unchanged) |

---

## 7. Exact next steps

**Done session 2:** compile fix ✅ · router + `RequireAuth` + `AppLayout`/`AppShell` ✅ ·
`LoginPage` ✅ · **Dashboard** ✅ · **Collections** + milk form ✅ · template leftovers removed ✅ ·
vitest green ✅.

**Done session 3:** **Sales** ✅ (line-item form, filters, slide-over detail, reverse) ·
palette "New sale invoice" now opens a real dialog ✅ · **BUG-4 fixed & verified** ✅ ·
sale form wired into `QuickEntryHost` ✅.

**Done session 3b:** **Payments** ✅ (list, filters, invoice allocation, reverse) ·
payment form wired into `QuickEntryHost` ✅ · **BUG-5 found, root-caused and fixed** ✅
(commit-before-response middleware; 8/8 stale → 0/8) · backend suite + lint re-verified ✅.

**Done session 4:** **Production** ✅ (batch list + date/status/product filters + slide-over batch
detail) · multi-input **batch-create form** with live cost/yield estimates + create-&-complete /
save-as-draft ✅ · complete + admin reverse with reason ✅ · `batch` quick-entry wired ✅ ·
lifecycle verified live (draft → complete → reverse, stock conserved) ✅.

**Done session 5:** **Inventory** ✅ (valuation KPIs + stock table + **movement ledger** tabs) ·
**slide-over stock detail** with recent movements ✅ · **stock-adjustment dialog** (product,
movement type, signed delta, optional unit cost, reason) mirroring API validation ✅ ·
`adjustment` quick-entry wired from the palette, header, row and panel ✅ · live lifecycle verified
(spoilage −1 → 20.628 → compensating +1 → 21.628) plus all four 422 rules ✅ ·
`useInventorySummary` + `useProductMovements` hooks added ✅.

**Done session 6:** **Directory** ✅ — **Products**, **Customers**, **Farmers** screens, each a
filterable `DataTable` + create/edit dialog + **slide-over detail panel** (customer: balance /
statement / invoices / receipts + record-payment; farmer: balance / statement / collections /
payouts + pay-farmer; product: valuation + recent movements + adjust stock) ·
`useDeactivate*` / `usePayFarmer` / entity-detail hooks + `StatementTable` ✅ ·
`FRONTEND-BUG-2` (`h-4.5`) fixed ✅ · 8 new Playwright specs, **18/18** total ✅ ·
2 test failures fixed properly (nested-modal clicks; a wrong-tab assertion) and 2 real
business rules pinned (customer 409 on owed balance; farmer payout 422) ✅.

**Done session 7:** **Expenses** ✅ — range **spend/entries/top-category KPIs** (from
`/reports/expenses`, so totals are not page-limited), a filterable `DataTable` (date range /
category / search / show-reversed), a create/edit `ExpenseForm` with **inline category creation**
(admin) and a **slide-over detail** panel · **admin reverse** with reason (soft, audited) ·
`quickEntry('expense')` now opens a real dialog (**the last `ROUTE_FOR` entry is gone** —
`quick-entry-host.tsx` no longer routes away) · API additions: `expensesApi.get` /
`createCategory`, `useExpense` / `useUpdateExpense` / `useCreateExpenseCategory`, broadened
expense invalidation ✅ · **FRONTEND-BUG-4 fixed**: Ctrl+K now actually opens the command palette
(`useHotkey('mod+k')`), previously advertised but unbound ✅ · 1 new component test (5 files /
**13 tests**) + 4 new Playwright specs, **22/22** total ✅.

**Done session 8:** **Reports** ✅ — a date-range control (7/30/90 days, this month, custom; the
window is persisted) driving **six views**: an **Overview** (6 summary KPIs + a **P&L statement**
+ expenses-by-category and revenue-by-product breakdowns), plus **Sales**, **Procurement**,
**Production**, **Expenses** and **Products** tables. Report endpoints return a full array (no
page envelope), so a new reusable **`ReportTable`** sorts/paginates client-side (persisted
sorting, column visibility and page size) with a **totals row**; every table exports to CSV ✅ ·
**Authenticated CSV export** added: `apiDownload` (blob + `Content-Disposition` filename, with
401→refresh→retry) + `lib/download.ts::saveBlob` + `ReportExportButton` (FRONTEND-BUG-5) ✅ ·
**FRONTEND-BUG-6** handled: `forceMount` tab panes are hidden with
`data-[state=inactive]:hidden` ✅ · 1 new component test (`PnlTable`, **6 files / 17 tests**) +
4 new Playwright specs, **26/26** total ✅ · `/reports` placeholder removed.

**Done session 9:** **Settings** ✅ — six known `app_settings` keys rendered as **typed controls**
(text / select / money / switch / product picker) with inline validation, **dirty-tracking**
("Save changes" only PUTs the changed keys, "Reset" restores the loaded values), an **"Additional
settings"** group for unknown keys (nothing is hidden), and a **read-only mode for non-admins**
(the PUT endpoint is admin-only; the GET is not) ✅ · **Access & security** card showing the signed-in
account + a **Change password** button · the dialog was **extracted** to
`components/account/change-password-dialog.tsx` so the user menu and Settings share one
implementation (no duplication) ✅ · **`/settings` placeholder removed** (2 left) · a subtle typing
decision: money uses `inputMode="decimal"` text inputs (codebase convention) rather than
`type="number"`, so trailing zeros are not silently stripped ✅ · 1 new component test
(`SettingsForm`, **7 files / 24 tests**) + 6 new Playwright specs, **32/32** total ✅ ·
**E2E-BUG-1** fixed (production spec no longer hard-codes an editable demo product name) ✅.

**Done session 10:** **Users** ✅ (the first of the last two placeholders) — an **admin-only**
account screen: a filterable `DataTable` (role / active-inactive / search across name + email) with
a **"You"** marker on the signed-in row, a create/edit dialog (`UserForm`) that mirrors the API rules
(name 2–150, password ≥ 8 on create, optional on edit, **email immutable on edit**, duplicate email
→ 409 alert) and a **Deactivate** confirm (soft; the API never hard-deletes — reactivate by editing
the account) ✅ · two deliberate **self-lockout guards** beyond the API, matching its own "cannot
deactivate your own account" 409: your own row offers no Deactivate button, and the edit dialog locks
your own role + Active switch (the API would allow a last-admin self-demotion, which would lock the
workspace out of every admin function) ✅ · new reusable **`RequireAdmin`** guard
(`src/app/require-admin.tsx`) so a staff user who types `/users` gets an "Administrators only" panel
instead of a raw 403 — built to be reused by **Audit** next ✅ · new `useDeactivateUser` hook ·
`/users` placeholder removed (**1 left**) · 1 new component test (`UserForm`, **8 files / 30 tests**)
+ 6 new Playwright specs, **38/38** total ✅ · **E2E-BUG-2** found and fixed: the Reports KPI spec
asserted labels page-wide while the P&L table reuses the same words, so it passed only when it won
the fetch race ✅.

**Done session 11:** **Audit** ✅ — **the last placeholder; the frontend is now feature-complete
(15/15 routes real, 0 placeholders)**. An **admin-only**, append-only trail over `GET /audit-logs`:
a filterable `DataTable` (newest first) with a **date-range control** (Today / 7 / 30 / 90 /
**All time** / custom — defaults to *all time*, because an audit screen should not silently hide
older events), a **live Action picker** driven by `GET /audit-logs/actions` (so the list can never
drift from the data), an **Entity-type** filter (the 11 verified types, grouped by area — *not*
derived from the action prefix, which would be wrong), an **Actor** filter from `GET /users`, and
free-text search ✅ · row click **or** the eye button opens a **slide-over detail panel** that
resolves the action code to a label/icon/tone and renders the recorded `changes` payload in the
form it was written — **flat event key/values**, a **before → after diff** that lists only the
changed fields and reports the unchanged count, or an explicit "no field-level detail was recorded"
note — plus the raw JSON ✅ · **the date-range control was extracted to reusable modules**
(`components/data/date-range-control.tsx` + `lib/date-range.ts`) instead of duplicating Reports'
control; the extraction was **proven non-regressive first** (30 unit tests + 4/4 Reports specs),
then `reports/report-range.tsx` was deleted ✅ · `features/misc/placeholder-page.tsx` deleted (now
unreferenced) ✅ · 2 new unit/component test files (**10 files / 46 tests**) + **5 new Playwright
specs**, **43/43** total ✅ · the newest warning I introduced was fixed rather than left (icon as a
prop) ✅ · **a tooling gotcha found and documented**: deleting a module under a live
Vite dev server leaves a stale module graph that 404s the deleted file and stops the SPA mounting —
`npx tsc` stays clean, so it reads like a product break (see §3) ✅ · **the workspace was being used
by the user concurrently** (a `rajeev@milkledger.app` staff account + a stock adjustment appeared
mid-session); nothing of theirs was touched, and the new spec's assertions were deliberately
rewritten to **tolerate a concurrent writer** instead of assuming it is the only one ✅.

**Done session 12 — hardening; nothing user-facing was missing:**
**Route-level code-splitting** ✅ — a new `src/app/lazy-page.tsx` helper maps a **named** export to a
lazy component (this codebase uses named exports, and `React.lazy` only understands `default`, so
the helper avoids renaming anything or adding fake defaults). All 14 non-login screens are lazy;
`LoginPage` stays **eager** because it is the entry point and lazily loading it would add a
round-trip before anything can render. The **authenticated shell is deferred too**
(`AppLayout` is itself a lazy route, so `/login` no longer downloads the sidebar, command palette
or the six quick-entry forms): the entry chunk went **937.50 kB → 357.67 kB** (gzip 263.00 → 111.26 kB;
367.66 kB after the screen-splitting step alone),
the **>500 kB build warning is gone**, and the login first paint is **496 kB vs 937.50 kB**.
`RouteFallback` was extracted to `src/app/route-fallback.tsx` so both Suspense boundaries (shell and
page) can use it without importing the lazy shell module. Verified: full **63/63** E2E after each
step ✅.

**Playwright now covers every screen** ✅ — 5 new spec files, **20 new specs** (43 → **63**):
`login.spec.ts` (5), `dashboard.spec.ts` (3), `collections.spec.ts` (5), `sales.spec.ts` (5),
`notifications.spec.ts` (2). Two
new authoring patterns were adopted: (a) **a write path identifies its own row from the `POST`
response** (`page.waitForResponse`) rather than assuming it is the newest row — the workspace is
shared and in active use, and a concurrent writer means "the top row is mine" is unsafe; and (b)
**the `sales` write path proves identity before mutating** — it opens the slide-over and asserts the
unique note it typed, so it can never reverse someone else's invoice. The `collections` write path
identifies its row by a deliberately non-round quantity (`7.777 L`) because `q` only searches farmer
name/code. A real defect fell out of this (see §3 **FRONTEND-BUG-7**) ✅. The notification-center
specs closed the last "built but untested" feature of the brief (#5) — they assert the alerts are
**derived from the dashboard payload** and that **Mark all read persists across a reload** ✅.

**FRONTEND-BUG-7 fixed** ✅ — reversed milk collections were invisible (`include_reversed` defaults
to `false` and the page never sent it), leaving a `Reversed` badge and a `Reverse` button that could
never display that state. Added the **Show reversed** filter, mirroring Expenses ✅.

**`backend/.gitignore` created** ✅ — the repo now excludes the 1.7 MB live `dev.db`, `__pycache__`
and `.env`, so a `git add .` is safe (**255 files, no DB/bytecode**). ✅

**Done session 13:** `run.sh` (one-command stack, dependency-aware, reuses a running pair) ✅ ·
`scripts/db.sh` + `scripts/db.py` (read-only-by-default SQLite inspector, because `sqlite3` is not
installed) ✅ · root `README.md` ✅ · `RUNNING.md` rewritten around the one-command start ✅.

**Done session 14 — Daily Delivery Register** (`/deliveries`, the 16th screen):
date + morning/evening selector; **pre-filled editable quantities** for every active regular
customer; per-row usual-vs-today comparison with a "changed" flag; **skip / restore**; search and
"only changes"; live litres + expected revenue; **draft in localStorage** keyed by date+shift;
review-then-confirm as one transactional batch (**unique date+shift → 409**); confirmed registers are
**read-only** and can only be changed by an **admin correction with a mandatory reason** (in place,
audited, price snapshot kept); separate **manage-regulars** dialog for permanent profile changes and
a per-row **set-as-usual** action. Backend: 3 tables + migration `c08d01047fb5`, 22 new tests
(94 total). Frontend: 9 new unit tests (55 total) + 2 read-only E2E specs (65 total). Full detail
in §8. ✅

**Extended session 15 — multiple products per regular:** a customer can now have **several
standing products on the same shift** (e.g. 2 L milk + 1 kg curd + 0.5 kg paneer), and the register
can carry **one-off extra products** without touching the saved usual order. Profiles are unique on
`(customer_id, product_id, shift)`; items snapshot `product_id` and are unique on
`(register_id, customer_id, product_id)`. Totals are shown **per unit** (litres, kilograms, pieces)
because adding them together is meaningless; revenue remains one sum. The Add-product dialog only
offers products not already on that customer's register, and extras can be removed but never
skipped. Migration `4cd20d667592` backfills old items from their profile. Backend **104 tests**,
vitest **61**, Playwright **66/66**. ✅

**Next (all optional polish — no user-facing gap):**
1. **Component tests** for the two shared primitives with no direct test: `DataTable` and
   `ConfirmDialog`.
2. **FRONTEND-BUG-1** (long-standing 🟡): confirm the cmdk `Command.Dialog`
   `overlayClassName`/`contentClassName` props actually apply at runtime, or switch to a Radix
   `Dialog` + `Command` composition.
3. **Responsive verification** (checklist item **#11** is still only "built"): only desktop
   Chromium is exercised. Add a Playwright mobile project (`devices['Pixel 7']` / `iPhone`) and at
   minimum assert the mobile nav sheet opens and a table remains legible.
4. Optional: `manualChunks` for react/radix/tanstack to improve *caching* (the entry is already
   under the 500 kB warning threshold, so this is now a nicety, not a fix); `React.lazy` the
   command palette + quick-entry host behind on-demand mount.
5. (Backend hygiene, independent) re-run `pytest`; optionally `ruff format app tests`;
   add `.env.example` / `docker-compose.yml` (the root `README.md` exists since session 13).
6. Cleanup note: the Directory / Expenses / Users / Audit / **Collections** / **Sales** E2E specs
   create clearly-labelled `ZZ-QA …` records (or uniquely-valued probes) and
   soft-deactivate/reverse/restore them at the end (the API never hard-deletes). A few
   **inactive/reversed** rows and a small number of immutable `setting.update` audit rows therefore
   remain in `dev.db`; the customers' small opening balances still count toward receivables.
   `python -m app.seed --reset` restores pristine demo data. Note also the **pre-existing
   demo-product renames** documented in §3 — not caused by this work, and intentionally left in
   place. Session 14 also left **one confirmed demo register** for 2026-10-22 (`130 L`, one
   correction). Session 15 added **three audited multi-product demo profiles** (Hotel Blue Lagoon
   curd, City Sweets paneer, Greenfield Hostel evening curd), for **12 saved delivery profiles** in
   the live DB; no new register was confirmed.
7. **Delivery → money/stock posting (design decision, not a bug):** confirming a register records
   the operational delivery and expected revenue but does **not** create invoices/receivables or
   move product stock. If that is wanted, the natural next step is to post a per-customer invoice
   (or a single day-summary invoice) and an inventory `out` movement in the same transaction, with
   the existing reversal rules — see §8.

Full ordered list: `FRONTEND.md §9`.

**Run the stack:**
```bash
# backend (from the repo root) — one command starts everything:
scripts/reinit.sh              # add --fresh for a clean, re-seeded DB
# …or by hand:
cd backend && source .venv/bin/activate
export DATABASE_URL="sqlite:///./dev.db" SECRET_KEY=dev-secret-key
python -m alembic upgrade head
python -m uvicorn app.main:app --port 8010
# frontend (new terminal)
cd frontend && npm run dev    # http://localhost:5173  (proxies /api → :8010)
```
Login: `admin@milkleger.app` / `Admin@12345` (admin) · `staff@milkleger.app` / `Staff@12345`.
`DATABASE_URL` **must** be exported — without it the app tries PostgreSQL on `localhost:5432` and
crashes. Tests: `cd frontend && npm run test` (vitest, 61) · `npm run e2e` (Playwright, 66 — needs
the live stack) · `npm run lint` · `npm run build`.

---

## 8. Daily Delivery Register (session 14; multi-product session 15)

**Route:** `/deliveries` (sidebar **Operations → Deliveries**, `Truck` icon). Lazy-loaded like every
other screen.

### What the screen does

1. Pick a **date** (defaults to today, future dates not selectable) and a **shift**
   (morning/evening, defaults from the clock, switchable).
2. The page previews the register: **one row per active standing product** for that shift, with the
   customer, product name and **unit** (L / kg / pc), saved **usual quantity**, today's editable
   quantity, price per unit, line amount and status. A customer receiving milk and curd therefore
   has two rows.
3. Edit a quantity in place (decimals like `0.5`, `1.5`; keyboard-first: Tab/Enter, focus stays in
   the table). A changed row gets an amber **Changed** flag and the footer shows
   **N changed**; temporary edits are never written to the profile.
4. **Skip** marks one standing product **Not delivered** (quantity 0, amount ₹0, status `Skipped`);
   **Restore** brings the usual quantity back. The customer's other products are unaffected.
5. **Add product** opens a one-off product picker: choose any active non-walk-in customer on the
   register and a sellable product they do not already have, enter a quantity, and the page inserts
   an **extra** row. It has no usual quantity and is **removed**, never skipped. It does not touch
   the customer's saved profile. The API only allows this for a customer with at least one active
   standing product on that shift, so the register cannot become a general sales channel.
6. Toolbar: **search** by customer or product, **Only changes** (changed, skipped or extra rows),
   **Manage regulars** (permanent profiles), and a **today** shortcut.
7. Live summary: distinct customers, items delivered, **quantity per unit** (litres, kilograms and
   pieces are never added together), expected revenue, and exception counts. Confirm is blocked
   with a precise message if any line is invalid.
8. **Confirm register** opens a review dialog (per-unit totals, exceptions including extras,
   optional note). Confirming writes the register + items in one transaction and clears the draft.
   The page then shows a **confirmed banner** (who/when), disables the quantity inputs, and swaps
   the footer for **Correct register** (admins) or an explanatory note (staff).
9. **Admin correction** enters edit mode with a **mandatory reason**; saving updates the register in
   place, bumps `correction_count`, records before/after in the audit trail, and keeps each
   original price snapshot. A correction can add a new extra, change a saved extra, or remove an
   extra/product line by omitting it; there is no delete/reverse.
10. **Manage regulars** lists active profiles (`Customer · shift · product · usual qty · price`);
    a customer can have several products in the same shift. Add one, change a usual quantity, or
    remove that product from daily deliveries (soft deactivation, audited). **Set as usual** on a
    row is the explicit shortcut for a permanent change and pre-fills today's quantity as a
    convenience.

### Data model

`backend/app/models/delivery.py` (migration `4cd20d667592`, down `c08d01047fb5` →
`d21a164df39b`):

| Table | Key columns | Constraints |
|---|---|---|
| `customer_delivery_profiles` | `customer_id`, `product_id`, `shift`, `default_quantity NUMERIC(14,3)`, `is_active` | **unique (customer_id, product_id, shift)**; FKs; `is_active` = soft removal, history kept |
| `delivery_registers` | `register_date`, `shift`, `status`, totals, `note`, `confirmed_by/at`, `correction_count` | **unique (register_date, shift)** → a second confirm is a 409 |
| `delivery_items` | `register_id`, `customer_id`, `product_id` (nullable for legacy only), `profile_id` (nullable = one-off extra), `usual_quantity`, `quantity`, `unit_price NUMERIC(18,2)`, `line_total`, `is_skipped` | **unique (register_id, customer_id, product_id)**; FKs; product/price snapshots keep history stable |

The migration **backfills `delivery_items.product_id`** from the item's profile for existing rows,
then adds the product FK/index and swaps both unique keys. `alembic check` is clean, and the
downgrade restores the old keys/column (it fails loudly rather than silently if the data already
has several products for one customer/register).

Audit actions: `delivery.confirm`, `delivery.correct`, `delivery_profile.create/update/deactivate`;
entity types `delivery_register`, `customer_delivery_profile`.

### API

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/api/v1/daily-deliveries/preview?delivery_date=&shift=` | any signed-in | rows (one per standing product) + any `saved_register` for that date/shift |
| POST | `/api/v1/daily-deliveries` | staff/admin | confirm one register (201; 409 if date+shift exists; future date rejected) |
| GET | `/api/v1/daily-deliveries?delivery_date=&shift=` | any | list confirmed registers (paged) |
| GET | `/api/v1/daily-deliveries/{id}` | any | one register with items |
| PATCH | `/api/v1/daily-deliveries/{id}` | **admin** | audited correction (reason required; can change date/shift/items; price snapshot kept) |
| GET | `/api/v1/delivery-profiles?include_inactive=` | any | saved usual quantities, one per product |
| POST/PATCH/DELETE | `/api/v1/delivery-profiles[/{id}]` | staff/admin | add / change / soft-remove a standing product |

Item payloads accept `profile_id` and/or `product_id` (extras send only `product_id`). Preview rows
and register items expose `product_id`, `product_name`, `product_unit` and `profile_id`; registers
also expose `customer_count` and `totals_by_unit`. For backward compatibility an item with neither
id resolves through the customer's single active profile on that shift, and returns a 422 asking for
a product when the customer has several.

### Rules worth knowing

- **Prefill only active profiles.** Inactive customers and profiles (including a customer that is
  no longer on daily delivery) are excluded; the query is shift-scoped. A customer can legitimately
  appear multiple times (once per product); summaries count distinct customers and separate items.
- **Standing products vs extras.** A profile is the usual order and lives in
  `customer_delivery_profiles`; an extra is just a `delivery_items` row with `profile_id = NULL`
  and a `product_id`. Extras require at least one active profile for that customer+shift and
  cannot be skipped (remove them from the register instead).
- **Temporary ≠ permanent.** The page only ever writes a profile through *Set as usual*,
  *Manage regulars*, or the API; register edits/extras live in `localStorage`
  (`milkleger.delivery-draft.v2.<date>.<shift>`) until confirm/discard. The `v2` key reflects the
  line-key change; an old `v1` draft is ignored rather than applied to the wrong product.
- **Totals are unit-aware.** Litres, kilograms and pieces are summed separately
  (`totals_by_unit`); revenue is the single sum of each line's quantity × price snapshot.
- **Removal is reversible, per product.** `DELETE /delivery-profiles/{id}` soft-deactivates one
  standing product; adding the same customer+product+shift again reactivates the saved row (same
  id, new quantity) and audits the previous quantity. Other products are untouched.
- **Duplicates are impossible at the DB level**, not just in the service:
  `(customer, product, shift)` for profiles and `(register, customer, product)` for items.
- **Corrections are additive.** A register keeps its id and each original price snapshot; the audit
  entry stores a before/after diff keyed by customer+product and the reason. Existing lines are
  matched by `profile_id`, then `(customer_id, product_id)`; a legacy payload without either works
  only when that customer has a single line. Staff get a 403 with a readable message.
- **No future deliveries** — confirm and correction reject dates after today.

### Verification

- `backend/tests/test_deliveries.py` — **32 tests** covering prefill, exclusions, decimals, temp vs
  permanent change, skip/restore, multi-product prefill/confirm, per-unit totals, one-off extras
  (including the "must be a regular" and "cannot skip" rules), duplicate product lines, profile
  uniqueness/update collisions, adding/removing extras in a correction, future dates, staff 403,
  mandatory reason, snapshot retention and audit rows. Full suite **104 pass**.
- `frontend/src/features/deliveries/delivery-utils.test.ts` — **15 tests** for per-unit totals,
  multi-product line keys, extras, diffs, validation, decimals and v2 drafts. Vitest **61 pass**.
- `frontend/e2e/deliveries.spec.ts` — **3 read-only specs** on a fixed 2020 date (edit → changed →
  only-changes, skip, draft survives reload, discard; add/discover an extra product without
  writing; dialogs open without writing). Playwright **66/66**.
- Live migration on 2026-10-23: backed up `dev.db`, applied `4cd20d667592`, verified the preview
  returns multiple rows per customer with product/unit fields, and created three audited demo
  profiles (curd/paneer) through the API. The prior 2026-10-22 register was left intact.
- Manual write flow on 2026-10-22 (session 14): confirm 129 L, admin correction 36 → 37 L with a
  reason, **130 L / ₹15,600**, `correction_count = 1`. The register is left in the live DB as sample
  history.

### Deliberate boundary

Confirming **does not** create invoices/receivables or decrement stock, even for curd/paneer. It
records the operational delivery and expected revenue using a price snapshot per product, leaving
money and stock in their existing, already-audited flows. This keeps the register safe to use
alongside the current sales process; posting invoices/stock movements from it would be a separate
feature (see §7 item 7).


---

## 9. Language switch & UI simplification (session 16)

The brief: add a language toggle in settings, translate page names and buttons into **conversational
Nepali** rather than formal/literal Nepali, and remove implementation detail from the interface.

### What changed

- **Per-device preference.** `prefsStore` (`milkleger.prefs.v1`) now holds `language: 'en' | 'ne'`;
  existing saved preferences merge to English automatically. The choice is offered in the top-bar
  preferences popover **and** on **Settings → Language**, and persists across reloads.
- **Lightweight dictionary.** `frontend/src/lib/i18n.tsx` is an exact-phrase English→Nepali
  dictionary (375 entries) plus a handful of count/date regex rules and `{placeholder}`
  interpolation. Unknown strings fall back to English; no i18n dependency was added.
- **Conversational copy.** Navigation, page titles, buttons, table headers, status badges, filters,
  dashboard KPIs, delivery summaries, settings labels/help, login, notifications and empty/error
  states now switch together. Examples: `Dashboard → ड्यासबोर्ड`, `Deliveries → डेलिभरी`,
  `Milk collections → दूध संकलन`, `Settings → सेटिङ`, `Save changes → परिवर्तन सेभ गर्नुहोस्`.
- **Shared primitives translate automatically.** `Button`, `Label`, `CardTitle`/`CardDescription`,
  `Badge`, `EmptyState`, `Field`, `Input`/`Textarea` placeholders, dialog/sheet titles, select
  items and segmented controls translate direct string children. Dynamic strings pass through
  `t(text, vars)`.
- **Simplified UI.** Removed every page-level description, the raw “Additional settings” key/value
  section and its developer copy, the technical login footer, the preferences-storage footer, and
  verbose delivery/collection/sales mechanism notes. The delivery footer now says only that a
  confirmed register cannot be edited. `scripts/package-lock.json` remains untouched pending
  approval.

### Verification

`tsc --noEmit` 0 errors · production build OK · vitest **63/63** (12 files, including language
switch/persistence and placeholder interpolation) · Playwright **67/67** (new language spec switches
to Nepali, reloads, checks Settings, then switches back) · backend **104/104** · ruff clean. The
English flow was re-run in full after the changes, so the default experience is unchanged.

### Deliberate boundary

The switch covers interface chrome and operational copy, not user-entered data, product names,
customer names, or server error text. Dates remain in English because `date-fns` has no Nepali
locale in the installed version. The language work is **uncommitted** pending the user's go-ahead.
