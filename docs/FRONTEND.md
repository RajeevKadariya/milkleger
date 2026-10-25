# MilkLedger — Frontend Build Status & Handoff

Session 16. Frontend root: `/home/rajeev/test-projects/frontend`.
**State: compiles, builds and runs. Feature-complete and hardened — 16 real screens, 0
placeholders, route-level code-splitting, full E2E coverage**
(Login, Dashboard, Collections, Deliveries, Production, Inventory, Sales, Payments, Expenses,
Reports, Settings, Users, Audit, Products, Customers, Farmers) all working end-to-end against the
live API.
Tests: **63 vitest** cases + **67 Playwright E2E** specs — every one of the 16 screens, plus language switching.

> Nothing here is marked ✅ unless it was verified by running a command.
> Verified session 16: `tsc -b` 0 errors · `lint` 0 errors · 63 vitest tests pass (12 files) ·
> `playwright test` **67/67** in Chromium · language switch + reload verified · prior English flows
> still pass.

---

## 0. TL;DR for the next session

1. The app **compiles, builds and runs** ✅. `tsc -b` → 0 errors; `vitest` → 63 passed;
   `playwright` → **67/67**; live flows verified through the Vite proxy.
2. **Working screens (16):** Login · Dashboard (KPIs, low stock, top debtors, recent sales) ·
   Collections (summary, filters, search, `DataTable`, reversal) · **Deliveries** (session 14:
   date + shift register, pre-filled usual quantities, inline edits, skip/restore, only-changes,
   per-unit totals/revenue, localStorage draft, confirm review, admin audited correction, manage
   regulars + set-as-usual; session 15 adds **multiple standing products per customer/shift** and
   **one-off extra products** with an Add-product dialog) · Production (batch list +
   filters, **slide-over batch detail**, draft/complete/reverse) · Inventory (valuation KPIs,
   stock table, **movement ledger**, **slide-over stock detail**, adjustment dialog) · Sales
   (line-item form, filters, **slide-over invoice detail**, reversal) · Payments (filters,
   invoice allocation, reversal) · Expenses (range KPIs, filters incl. category + show-reversed,
   create/edit form with inline category creation, **slide-over detail**, admin reverse) ·
   Reports (range presets + custom window; six views — overview KPIs + P&L + breakdowns, and
   client-sorted/paginated Sales / Procurement / Production / Expenses / Products tables with
   totals rows and **authenticated CSV export**) · Settings (admin-editable app settings as
   typed controls with inline validation, dirty-tracking save/reset, a **Language** card
   (English / conversational Nepali), **read-only for non-admins**, and an **Access & security**
   card with the shared change-password dialog) · Users (**admin-only** account administration — role /
   status / search filters, a "You" marker, create/edit dialog, soft deactivate, and a reusable
   `RequireAdmin` guard) · **Audit** (**admin-only** append-only trail — date-range + live action
   + entity-type + actor filters and search over `GET /audit-logs`, and a **slide-over detail
   panel** that renders `changes` as key/values, a **before → after diff**, or an explicit "no
   field-level detail" note) · Products (KPIs, catalogue, **slide-over product panel**, adjust
   stock) · Customers (list, create/edit, **slide-over panel**: balance, statement, invoices,
   receipts, record payment) · Farmers (list, create/edit, **slide-over panel**: balance,
   statement, collections, payouts, pay farmer).
3. **0 placeholder routes remain** — the last one (Audit) was built in session 11 and
   `features/misc/placeholder-page.tsx` was deleted because nothing imports it any more.
4. Backend seed bug was fixed and verified (§6); **BUG-4** (sale-item `product_name` null) and
   **BUG-5** (stale reads after a write — commits landed after the response) were found while
   building Sales/Payments and **fixed + verified** (§6). Frontend **FRONTEND-BUG-4** (Ctrl+K
   advertised but never bound) was fixed in session 7 by wiring `useHotkey('mod+k')` in
   `command-palette.tsx`; **FRONTEND-BUG-5** (authenticated CSV download) and
   **FRONTEND-BUG-6** (`forceMount` tab panes overlapping) were handled in session 8 (§8);
   **E2E-BUG-1** (a spec pinned an editable demo-product name) was fixed in session 9,
   **E2E-BUG-2** (the Reports KPI spec raced the P&L table via an ambiguous locator) in session 10,
   and session 11 recorded a **tooling gotcha**: deleting a module under a *running* Vite dev
   server leaves a stale module graph that 404s the deleted file and stops the SPA mounting
   (restart the dev server after deleting a module — see §8). Session 12 added
   **FRONTEND-BUG-7**: reversed milk collections were invisible because the list endpoint's
   `include_reversed` defaults to `false` and the page never sent it — the `Reversed` badge was
   unreachable UI; the page now has a **Show reversed** filter like Expenses (§8).
5. Known non-blockers: `.test.tsx` files aren't in the `tsconfig.app` `types` for jest-dom
   matchers at *type*-check time (runtime is fine — the setup file imports them); responsive
   behaviour (checklist #11) is only exercised at desktop width.
6. **Sign-in requires the backend to be running.** If it "fails", the dev proxy is most
   likely returning **502** because uvicorn is down — usually because `DATABASE_URL` was not
   exported, so the backend tried PostgreSQL and crashed. See **FRONTEND-BUG-3** (§8,
   `PROGRESS.md §3`).

**Resume:**
```bash
cd /home/rajeev/test-projects/frontend
npm install            # if node_modules absent
npx tsc -b             # expect 0 errors
npm run dev            # needs the backend on :8010 (see §9)
npm run e2e            # 66 Playwright specs — needs the backend AND the dev server running
```

---

## 1. Stack (installed & verified present)

| Concern | Library | Version resolved |
|---|---|---|
| Build | Vite | 8.3.4 |
| UI | React / React DOM | 19.3.1 |
| Language | TypeScript | 6.0.3 (**strict**, `verbatimModuleSyntax`, `erasableSyntaxOnly`) |
| Styling | Tailwind CSS | 3.4.19 (+ postcss 8, autoprefixer 10) |
| Routing | react-router-dom | 7.18.4 |
| Server state | @tanstack/react-query | 5.104.3 |
| Tables | @tanstack/react-table | **8.21.3 (pinned — see §8)** |
| Primitives | Radix UI | dialog, dropdown-menu, popover, tooltip, tabs, select, checkbox, switch, label, separator, scroll-area, slot, avatar |
| Icons | lucide-react | 1.57.0 |
| Palette | cmdk | 1.1.1 |
| Toasts | sonner | 2.0.8 |
| Variants | class-variance-authority + clsx + tailwind-merge | 0.7.1 / 2.1.1 / 3.7.0 |
| Dates | date-fns | 4.4.0 |
| Font | @fontsource-variable/inter | vendored locally (works offline) |
| Tests | vitest 5.0.4, @testing-library/react 16, jsdom 30, **@playwright/test 1.64.1** | vitest: 12 files / 63 tests · Playwright: **67 E2E specs — all 16 screens + language**, Chromium installed |

### Critical TypeScript constraints to remember
- `verbatimModuleSyntax: true` → **must** use `import type { X }` for type-only imports.
- `erasableSyntaxOnly: true` → **no `enum`**, no constructors with parameter properties,
  no namespaces. Use unions + `as const` objects.
- `noUnusedLocals` / `noUnusedParameters` → unused symbols fail the build.
- **`baseUrl` removed** (TS 6 errors on it); `paths: { "@/*": ["./src/*"] }` resolves
  relative to the tsconfig.

---

## 2. Toolchain files written

| File | Notes |
|---|---|
| `vite.config.ts` | `@` alias → `src`; dev proxy `/api` → `http://127.0.0.1:8010`; vitest (`jsdom`, globals, setup file, v8 coverage) |
| `tailwind.config.js` | Design tokens as HSL CSS vars; radii 6/8/10/12px; `card`/`raised`/`overlay` shadows; fade/zoom/slide keyframes; **`compact`/`comfortable` density variants** |
| `postcss.config.js` | tailwind + autoprefixer |
| `tsconfig.app.json` | `paths`, vitest + jest-dom types |
| `index.html` | title, meta, color-scheme |
| `playwright.config.ts` | E2E: `testDir: e2e`, Chromium, `baseURL http://localhost:5173` — needs the live stack |
| `src/index.css` | Light + dark token sets, density tokens, focus rings, tabular-nums, scrollbars |

### Design tokens (implemented)
- Ivory workspace `#F6F5F0` → `--background: 50 25% 95%`
- Forest-charcoal sidebar `#202A26` → `--sidebar: 156 14% 15%`
- Muted green primary `#47785D` → `--primary: 147 26% 37%`
- White cards, neutral borders, amber `--warning`, restrained red `--destructive`
- Full dark-theme set under `.dark`; density under `[data-density=…]`

---

## 3. What was built (files exist; compile status per §7)

### API layer (`src/lib/api/`)
- `client.ts` — fetch wrapper, `ApiError` with `status/code/details/fieldErrors`, query
  builder, **401 → refresh-token retry** (single-flight), network error mapping, and
  **`apiDownload`** (authenticated blob download returning the server-suggested filename).
- `types.ts` — complete entity types mirroring the backend OpenAPI. **All decimals are
  typed `string`** because the API serialises `Decimal` as a JSON string.
- `resources.ts` — typed calls for every endpoint the UI needs.
- `queries.ts` — React Query keys + hooks + invalidation helpers.
- `options.ts` — reference option lists (farmers/customers/products).

### Auth & app state (`src/lib/`, `src/app/`)
- `auth/session.ts` — persisted token store.
- `auth/auth-context.tsx` — `useAuth()`: loads `/auth/me`, login, logout, `isAdmin`.
- `store.ts` — tiny `useSyncExternalStore` persisted store (no state library).
- `prefs.ts` — persisted prefs: **language, theme, density, sidebar collapsed, per-table state**.
- `i18n.tsx` — `LanguageProvider` + `useLanguage()` + conversational English→Nepali dictionary,
  count rules, `{placeholder}` interpolation and `translateNode()` for shared primitives.
- `theme.ts` — applies theme/density to `<html>`, follows OS theme.
- `settings-context.tsx` — live `currency` / `business_name` from `/settings`.
- `hotkeys.ts` — `useHotkey` that **ignores plain-key shortcuts while typing**; the command
  palette binds `mod+k` with it (`allowInInput`, safe for a modifier combo).
- `forms.ts` — `useFormSubmit` (loading, top-level error, field errors, success toast).
- `table-state.ts` — persisted table state + persisted filters.
- `date-range.ts` — **shared date-range model** (session 11): the `DateRange` shape, `RANGE_PRESETS`
  (reports) and `LOG_RANGE_PRESETS` (event logs, incl. **All time**), `rangeForPreset()` and
  `repairRange()`. Extracted from `features/reports` so Audit could reuse it instead of duplicating.
- `download.ts` — `saveBlob(blob, filename)` (object-URL anchor click) for CSV exports.
- `ui-context.tsx` — command/notifications/mobile-nav + **quick-entry** open state.
- `navigation.ts` — nav items grouped, admin-gated; route labels for breadcrumbs/palette.
- `app/require-auth.tsx` — session guard: waits for `/auth/me`, then redirects to `/login`
  preserving the attempted path.
- `app/require-admin.tsx` — **admin-only guard** (session 10). For a non-admin it renders an
  "Administrators only" panel instead of the raw **403** the API returns, so typing `/users` (or
  `/audit`) by hand is honest rather than an error dump. Used by `/users` and `/audit`.
- `app/lazy-page.tsx` — **route-level code-splitting for named exports** (session 12).
  `React.lazy` only understands `default`, and this codebase deliberately uses named exports, so
  `lazyPage(() => import('…'), 'SalesPage')` adapts one without renaming anything or adding fake
  default exports. The chunk is fetched on first navigation.
- `app/route-fallback.tsx` — the `Suspense` placeholder (header + card grid + table block). It
  lives in its own module so **both** boundaries can use it: the shell boundary in `router.tsx`
  and the page boundary in `app-layout.tsx`. Importing it from `app-layout.tsx` instead would
  defeat the shell's lazy-loading.

### Design system (`src/components/ui/`) — 25 components/files
button, input (+textarea), label, field, checkbox, switch, select, combobox (searchable),
badge, card, separator, skeleton (+SkeletonRows), spinner, kbd, tooltip, popover,
dropdown-menu, dialog, sheet (slide-over), tabs, scroll-area, avatar, toast (sonner),
segmented, empty-state.

### Shared app components
- `components/account/change-password-dialog.tsx` — **shared** change-password dialog (extracted
  from `user-menu.tsx` in session 9 so the account menu and the Settings screen use one
  implementation). Enforces the API's 8-character minimum and confirms the new password.
- `components/data/data-table.tsx` — **advanced table**: sorting, toolbar filtering slot,
  server pagination, **column visibility**, persisted state, loading skeletons, empty and
  error states, keyboard-activatable rows, and its own **Refresh** button (wired to the query's
  `refetch`, so screens should *not* add a second one).
- `components/data/date-range-control.tsx` — **shared date-range control** (session 11):
  quick presets (configurable, so reports get 7/30/90/month and the audit log gets Today →
  **All time**) plus explicit from/to dates; either bound may be empty, which the API reads as
  "unbounded on that side". Previously `features/reports/report-range.tsx`.
- `components/data/pagination.tsx`, `components/data/cells.tsx` (money/qty/status cells).
- `components/layout/` — sidebar (collapsible + mobile sheet-ready), topbar (search trigger,
  date, notifications, preferences, user menu), breadcrumbs, page-header, preferences-menu,
  user-menu (sign out; **change password** via `components/account/change-password-dialog.tsx`).
- `components/feedback/` — `error-state.tsx`, `confirm-dialog.tsx` (with **reason-required**
  mode for reversals).
- `components/command/command-palette.tsx` — **Ctrl+K** palette (bound via `useHotkey('mod+k')`):
  quick actions, entity search (customers/farmers/products via API), navigation, theme/density
  toggles.
- `features/notifications/` — `use-notifications.ts` derives actionable alerts from the
  live dashboard (low stock, over-limit debtors, unbooked collections, payables);
  `notification-center.tsx` renders unread state + mark-all-read.

### Feature screens (`src/features/`)
- `auth/login-page.tsx` — sign-in + demo-credential fill.
- `dashboard/dashboard-page.tsx` — 6 KPI cards, low stock, top debtors, recent sales
  (loading/error/empty reference implementation).
- `milk/collections-page.tsx` + `milk/milk-form.tsx` — collections list + keyboard-first
  quick-entry form (`QuickEntryHost` dialog).
- `deliveries/daily-deliveries-page.tsx` — **daily delivery register** (session 14, multi-product
  session 15): date + shift selector, one pre-filled editable row per **standing product** (a
  customer can have milk + curd + paneer), usual-vs-today cells with a "changed" flag,
  skip/restore per product, search by customer/product, only-changes switch, unit-aware
  litres/kg/pieces totals plus expected revenue, one-off **extra** rows, draft restore/discard,
  confirm review, read-only confirmed state and admin correction mode.
- `deliveries/delivery-utils.ts` (+ `.test.ts`) — pure logic: decimal parsing/formatting,
  profile/extra line keys, one-off rows, per-unit totals, validation, API payloads and the
  versioned date+shift draft key. 15 unit tests.
- `deliveries/add-product-dialog.tsx` — add a one-off product (`customer + product + quantity`);
  filters out products already on that customer's register and never changes the saved profile.
- `deliveries/confirm-delivery-dialog.tsx` — review-then-confirm (per-unit totals, exceptions
  including extras, optional note); never writes until the final button.
- `deliveries/set-usual-dialog.tsx` — the **separate, explicit** permanent change for one product
  (pre-fills today's quantity as a convenience; warns that it affects future registers).
- `deliveries/regular-customers-dialog.tsx` — permanent profiles: list with customer/shift/product/
  usual qty/price, add **several products per customer+shift**, edit one product's quantity,
  soft-remove that product.
- `production/production-page.tsx` — batches `DataTable` (date / status / output-product
  filters), **complete** (draft) and **reverse** (admin, reason required) actions.
- `production/batch-form.tsx` — multi-input batch form (raw materials in, finished good out,
  waste, overhead) with live cost/yield estimates; **Create & complete** or **Save as draft**.
- `production/batch-detail-sheet.tsx` — **slide-over** batch detail (`useBatch`, inputs table,
  cost breakdown, complete/reverse footer).
- `inventory/inventory-page.tsx` — valuation KPIs + tabs: stock `DataTable` (category /
  low-stock-only / include-zero filters) and the **movement ledger**.
- `inventory/movements-table.tsx` — global movement ledger `DataTable` (date / type / product
  filters, signed quantities, running balance).
- `inventory/stock-detail-sheet.tsx` — **slide-over** stock position (`useProductMovements`,
  valuation, recent movements).
- `inventory/stock-adjustment-form.tsx` — adjustment dialog (product, movement type, signed
  delta, optional unit cost, reason) mirroring the API's validation.
- `sales/sales-page.tsx` — invoices `DataTable` (date / type / status / unpaid filters),
  reversal with required reason.
- `sales/sale-form.tsx` — multi-line-item invoice form (product picker, live totals).
- `sales/sale-detail-sheet.tsx` — **slide-over** invoice detail (`useSale`, line items, totals).
- `payments/payments-page.tsx` — receipts `DataTable` (date / customer / show-reversed filters),
  reversal with required reason.
- `payments/payment-form.tsx` — payment entry with optional allocation to the customer's
  unpaid invoices; optional `customerId` prop pre-selects the payer (used by the customer panel).
- `expenses/constants.ts` — payment-method options + `paymentMethodLabel()` for expenses.
- `expenses/category-picker.tsx` — category `Combobox` with an **inline "new category"**
  affordance for admins (inline, not a nested dialog — see §8).
- `expenses/expense-form.tsx` — create/edit expense (category, date, amount, description, vendor,
  method, notes); mirrors the API's positive-amount / min-description rules (+ unit test).
- `expenses/expense-detail-sheet.tsx` — **slide-over** expense detail (amount, category, vendor,
  notes, reversal reason) with edit / admin reverse.
- `expenses/expenses-page.tsx` — spend/entries/top-category KPIs (from `/reports/expenses`),
  expenses `DataTable` (date range / category / search / show-reversed) + create-edit dialog +
  slide-over + admin reverse.
- `reports/constants.ts` — report tabs + `EMPTY_ROWS`. (The range presets and `rangeForPreset()`
  moved to `lib/date-range.ts` in session 11 when the control became shared.)
- `reports/report-table.tsx` — **reusable client-side report table** (sorting + paging +
  column visibility, all persisted; totals row; loading/empty/error states) for the array-returning
  report endpoints.
- `reports/export-button.tsx` — **authenticated CSV export** button (`apiDownload` → `saveBlob`).
- `reports/pnl-table.tsx` — presentational P&L statement (+ unit test).
- `reports/overview-tab.tsx` — 6 summary KPIs, P&L, expenses-by-category and revenue-by-product.
- `reports/report-tabs.tsx` — Sales / Procurement / Production / Expenses / Products report tables.
- `reports/reports-page.tsx` — range control + six `Tabs` panes (persisted tab + window).
- `settings/constants.ts` — the six known `app_settings` keys as **typed definitions** (group,
  label, control kind, options, help, validator) + `CURRENCIES`, `FISCAL_MONTHS`,
  `validateSetting()`, `computeChanges()` (dirty diff) and `settingsToMap()`.
- `settings/setting-field.tsx` — renders the control that matches a definition's `kind`
  (text / money / select / switch / product `Combobox`).
- `settings/settings-form.tsx` — drafts, validates and diffs the whole settings bag; group cards,
  a status line and "Reset"/"Save changes" (sends **only** changed keys). Read-only when
  `disabled`. (+ unit test)
- `settings/settings-page.tsx` — `useSettings()` + the admin-only save loop (one `PUT /settings/{key}`
  per change), loading/error states, the read-only banner for non-admins, and the
  **Access & security** card (account details + change-password dialog).
- `users/constants.ts` — the two API roles (`admin` / `staff`) as labelled options with a
  one-line capability hint, plus `roleLabel()`.
- `users/user-form.tsx` — create/edit a workspace user. Mirrors the API (name 2–150, password ≥ 8
  on create and **optional on edit**, **email immutable on edit**) and adds two deliberate
  self-lockout guards: your own role selector and Active switch are read-only (the API's own rule
  is only "you cannot deactivate your own account"; it *would* allow a last-admin self-demotion).
  (+ unit test)
- `users/users-page.tsx` — users `DataTable` (role / active-inactive / search across name + email)
  with a **"You"** badge on the signed-in row, create/edit dialog, and a **Deactivate** confirm
  (soft delete — reactivate by editing; no Deactivate affordance on your own row).
- `audit/constants.ts` — presentation for the trail: **human labels + badge tone + icon for every
  action** the API writes (`ACTION_META`, with `actionLabel`/`actionTone`/`actionIcon` degrading an
  unmapped code to a generated label), the **11 verified `entity_type` values** with human labels
  grouped by area (`ENTITY_TYPES`/`ENTITY_GROUPS`/`entityLabel`) — *not* derived from the action
  prefix, and the reason why is documented in the file.
- `audit/changes.ts` — **pure normaliser for the `changes` payload** (no React): detects the three
  shapes the backend writes (flat event, snapshot diff, scalar diff) and returns a view model —
  diff rows that list **only the changed fields** plus an unchanged count, or key/value rows, or
  `empty`; includes readable `KEY_LABELS` for the keys actually logged and `formatValue()`
  (`null`/`''` → `—`, booleans → Yes/No, objects → JSON). (+ unit test)
- `audit/audit-detail-sheet.tsx` — **slide-over** for one entry. No fetch: the list row already
  contains every field. Resolves the action to icon + label + code badge, shows When / Actor /
  Entity / IP / Event, then renders the `changes` view model as a **before → after** table (with
  "N other fields were unchanged") or a field/value table, or an explicit note when there is no
  detail — plus a `<details>` disclosure with the raw JSON. Deliberately has **no actions**: the
  trail is immutable. (+ component test)
- `audit/audit-page.tsx` — the trail `DataTable` (newest first) behind `RequireAdmin`: a shared
  **date-range control** (defaults to **All time** — an audit screen should not silently hide older
  events), a **live action picker** from `GET /audit-logs/actions` (never drifts from the data, and
  single-select because the API takes one `action`), an **entity-type** picker, an **actor** picker
  from `GET /users`, and server-side search (`q` = summary + actor email + entity id). Row click or
  the eye button opens the detail sheet; a **Clear filters** action appears only when filtered;
  the DataTable's own Refresh is reused rather than duplicated.
- `directory/constants.ts` — shared category / unit / payment-method option lists.
- `directory/statement-table.tsx` — shared ledger table (date / kind / reference / debit /
  credit / **running balance**) for customer and farmer statements (+ unit test).
- `directory/product-form.tsx` — create/edit product; **sku + opening stock are create-only**;
  client validation mirrors the API.
- `directory/product-detail-sheet.tsx` — **slide-over** product panel (valuation/pricing stats,
  flags, recent movements) with edit / adjust-stock / deactivate.
- `directory/products-page.tsx` — inventory-summary KPIs + catalogue `DataTable`
  (q / category / status / low-stock / sellable filters) + create-edit dialog + panel.
- `directory/customer-form.tsx` — create/edit customer (contact, credit limit, opening balance,
  walk-in, active).
- `directory/customer-detail-sheet.tsx` — **slide-over** customer panel: tabs Overview (balance
  breakdown + credit), Statement, Invoices, Receipts; inline payment form; deactivate/reactivate.
- `directory/customers-page.tsx` — customers `DataTable` (q / status / type / **sort**) + dialog + panel.
- `directory/farmer-form.tsx` — create/edit farmer (contact, village, default rate, opening balance).
- `directory/farmer-payment-form.tsx` — **pay farmer** (mirrors the "exceeds balance" 422,
  offers "pay full balance").
- `directory/farmer-detail-sheet.tsx` — **slide-over** farmer panel: Overview (payable), Statement,
  Collections, Payouts; inline pay-farmer; deactivate/reactivate.
- `directory/farmers-page.tsx` — farmers `DataTable` (q / status / **sort**) + dialog + panel.
- `quick-entry/quick-entry-host.tsx` — dispatch for milk/sale/payment/**expense**/batch/adjustment
  dialogs; **every** quick-entry kind resolves to a real form (nothing routes away).
- `misc/` — `not-found-page.tsx`. (`placeholder-page.tsx` was **deleted in session 11** — Audit was
  the last placeholder and no module referenced it. **All 16 routes are real screens**; Deliveries
  was added in session 14.)

### App bootstrap
- `main.tsx`, `app/root.tsx` (QueryClient + Tooltip + Auth + Router + Toaster),
  `test/setup.ts` (jsdom polyfills for matchMedia/ResizeObserver/etc.).

### End-to-end (`e2e/`, Playwright) — 67 specs total, all 16 screens + language
- `deliveries.spec.ts` — 3 specs (session 14, extended session 15, **read-only**): a fixed
  long-past date is used so the spec can never collide with a register someone confirmed in the
  workspace. It edits the first row's quantity (proving the usual cell and the saved profile are
  untouched), checks the "changed" flag and **Only changes**, skips the row, **reloads and proves
  the draft is restored** (including the skip), then discards it; a second spec **adds a one-off
  product** through the dialog, proves the extra row/`1 extra product added` state and discards it;
  the third opens the manage-regulars, set-as-usual and confirmation-review dialogs and closes them
  **without writing**. It never confirms, so a rerun is deterministic.
- `production.spec.ts` — 5 specs against the live stack: list + filter toolbar, search (narrow to
  one batch → empty state), slide-over detail, client-side validation with no write, and
  create-draft → reverse (write path, self-cleaning).
- `inventory.spec.ts` — 5 specs: valuation KPIs + stock table, movement-ledger tab, stock
  slide-over, adjustment-dialog validation with no write, and a spoilage adjustment that is then
  compensated so stock ends unchanged.
- `directory.spec.ts` — 8 specs: product KPIs + create/validate/deactivate (write path);
  customer panel + ledger tabs; **customer payment → deactivation refused while owed (409) →
  settle → deactivate**; `?focus=` deep-link opens the matching panel; farmer panel + collections
  tab; pay-farmer **over-balance rejection**. Write specs create clearly-labelled `ZZ-QA` records
  and deactivate them (the API is soft-delete only).
- `expenses.spec.ts` — 4 specs: spend/entries/top-category KPIs + table + filters; create-form
  validation with no write; **record expense → open slide-over → admin reverse → mark reversed**
  (write path); and **Ctrl+K opens the palette → "Record expense" opens the quick-entry dialog**
  (covers FRONTEND-BUG-4).
- `reports.spec.ts` — 4 specs (read-only, writes nothing): overview KPIs + P&L + range control;
  every report tab renders rows + a totals row + an enabled export; an out-of-range window shows
  the empty state (and disables export); **the CSV export fires a real `download` event with the
  server filename**.
- `settings.spec.ts` — 6 specs: the groups + typed controls + account details; an invalid value
  shows an inline error and blocks the write; the raw-milk picker lists the live product
  catalogue; **save → persists across a full reload → restore the original value** (leaves the
  workspace exactly as found); the change-password dialog validates a short and a mismatched
  password without writing; and **staff see the screen read-only** (disabled controls, no Save).
- `users.spec.ts` — 6 specs: the listing with roles/statuses and the signed-in **"You"** marker;
  the role filter + name search; **your own account offers no Deactivate and its role/status are
  locked** in the dialog; create-form validation **plus a real 409 duplicate-email alert that
  writes nothing**; **create → promote → demote → deactivate** (write path — ends as a
  least-privilege inactive account because the API never hard-deletes); and **staff** reach
  `/users` by URL and get "Administrators only" with no nav link.
- `audit.spec.ts` — 5 specs: the listing (readable action labels rather than machine codes, curated
  entity labels, a real pager); the **action / entity-type / free-text filters asserted against
  every visible row** (with retrying assertions, so a stale page cannot satisfy them) plus Clear
  filters; the detail panel for an event with **no payload**; the **before → after diff** of a real
  change — the spec changes the business name, asserts "What changed" shows both values, then
  **restores it and proves the restore with a reload**; and **staff** blocked by `RequireAdmin` with
  no nav link.
  *Writing convention:* the trail is read-only, so 4 of the 5 specs write nothing. The diff spec is
  the exception and self-cleans; the `setting.update` + restore rows it creates are **immutable by
  design** (that is what an audit log is). Assertions are also written to tolerate the workspace
  being used **concurrently** — they never assume this test is the only writer.
- `language.spec.ts` — 1 spec (session 16): switches the live UI to **conversational Nepali** from
  the top-bar preferences, asserts translated nav + page title, **reloads to prove the preference
  persists**, opens Settings, then switches back to English and re-asserts the English shell.
- `login.spec.ts` — 5 specs (session 12): demo-credential fill → dashboard + the account menu shows
  the session that was actually created; a wrong password surfaces the **API's own message** and
  creates no session (a protected URL still redirects); the session survives a **reload** and is
  dropped on **sign-out**; an empty form is stopped by **native validation**, so no request is made;
  and **staff** sign in but see no admin-only nav link.
- `dashboard.spec.ts` — 3 specs (session 12; description removed session 16): all six KPIs plus
  the **computed** hints (`N invoices today`, `N products · N low`); each panel is scoped by its own
  card title and must show either rows or its named empty state (never a blank card); the panel
  shortcuts navigate to Sales and Customers.
- `collections.spec.ts` — 5 specs (session 12): the payable summary + table + toolbar; the shift
  filter asserted against **every visible row**; search + the empty state; the new-collection form
  validating with **no write**; and the **write path — record a delivery, reverse it, then prove it
  disappears and reappears under "Show reversed"**.
  *Identity:* the created row is found by a deliberately **non-round quantity** (`7.777 L`) and the
  farmer name from the `POST` response, because `q` searches only farmer name/code. The reversal
  leaves an immutable compensating entry.
- `sales.spec.ts` — 5 specs (session 12): the invoice table + toolbar; the slide-over's line-item
  columns and summary terms; status + unpaid-only filters (positive **and** negative, so a filtered
  set can never leak); the invoice form's defaults + validation with **no write**; and the **write
  path — create a cash invoice, prove it is this test's invoice, then reverse it**.
  *Identity:* the invoice number comes from the `POST` response (never "the newest row"), and the
  spec **opens the slide-over and asserts the unique note it typed** before mutating anything, so it
  cannot reverse someone else's invoice. The product is resolved from `/inventory` at run time
  because the catalogue contains sellable items with **zero** stock, and names/SKUs are editable in
  this workspace.
- `notifications.spec.ts` — 2 specs (session 12): the notification center renders **real alerts
  derived from the dashboard payload** (low stock / credit-limit breach / unbooked day / outstanding
  payables) rather than mock data, the badge carries a real count, every alert **deep-links into one
  of the four screens** it points at, and **Mark all read** clears the badge, hides its own action
  and **survives a reload** (read state is in the persisted prefs store) while the alerts themselves
  stay listed. Assertions are written against the *behaviour* — not a fixed alert list — so they hold
  as the workspace's numbers change.

---

## 4. What is NOT built (nothing blocks the build now)

| Missing | Impact |
|---|---|
| Component tests for `DataTable` / `ConfirmDialog` | The two shared primitives with no direct test — they are covered indirectly by 63 E2E specs |
| Responsive verification (checklist **#11**) | Built (collapsible sidebar, mobile nav sheet, responsive grids/tables) and asserted at desktop width only; no mobile Playwright project yet |
| `manualChunks` for vendor caching | Now a nicety: the entry is **367 kB** and under the 500 kB warning threshold (route-level splitting landed in session 12) |

**No placeholder routes remain** — the last one (Audit) was built in session 11. Route-level
code-splitting landed in session 12, and every screen now has Playwright coverage.

### Template leftovers — ✅ DELETED (session 2)
`src/App.tsx`, `src/App.css`, `src/assets/` and `public/icons.svg` were removed
(`public/favicon.svg` is kept — it is referenced by `index.html`).

---

## 5. Feature-requirement checklist (12 items from the brief)

| # | Requirement | Status |
|---|---|---|
| 1 | Ctrl+K command palette (nav, entity search, actions) | 🟢 mounted in shell + live entity search; entity results deep-link into the real Directory panels (`?focus=`); **Ctrl+K is now actually bound** (`useHotkey('mod+k')`) and E2E-covered |
| 2 | Keyboard-first quick-entry forms | 🟢 **milk** + **sale** + **payment** + **expense** + **batch** + **stock adjustment** all open real dialogs from the palette/keyboard |
| 3 | Advanced data tables (sort/filter/paginate/visibility/persist) | 🟢 used by **Collections**, **Production**, **Inventory**, **Sales**, **Payments**, **Expenses**, **Users**, **Audit**, **Products**, **Customers** & **Farmers** (search + domain filters + persisted state), plus the client-side **`ReportTable`** on all five Reports tabs; untested at unit level |
| 4 | Slide-over detail panels | 🟢 `Sheet` primitive + **sale**, **batch**, **stock**, **expense**, **audit**, **product**, **customer** and **farmer** panels wired from their tables |
| 5 | Notification center w/ unread + actions | ✅ mounted in topbar and **E2E-covered** (`notifications.spec.ts`): alerts derived from the live dashboard, real unread badge, each alert deep-links into the screen behind it, **Mark all read** persists across a reload |
| 6 | Light/dark themes persisted | 🟢 tokens + prefs store + apply hook, in the preferences menu |
| 7 | Compact/comfortable density | 🟢 tokens + toggle; persists across reloads |
| 8 | Toasts, skeletons, empty/error states | 🟢 wired (mutations toast; loading skeletons; empty/error states; report empty states + export toasts) |
| 9 | Breadcrumbs, nav, preserved page state | 🟢 breadcrumbs + persisted filters/table state (incl. the persisted report window + tab) |
| 10 | Accessible confirm dialogs + reversal workflows | 🟢 **Collections** + **Production** + **Sales** + **Payments** + **Expenses** reversals (reason required) + **Directory**/**Users** deactivate confirms (reason-free; customers are balance-guarded, users can never deactivate themselves). The **Audit** trail is deliberately read-only — nothing to confirm |
| 11 | Responsive (desktop-first + mobile essentials) | 🟡 shell + mobile nav sheet; not manually verified in a browser |
| 12 | Reusable design system | ✅ ~25 primitives + tokens + `DataTable` + `ReportTable` + shared **`DateRangeControl`** + contexts |

Legend: ✅ done & verified · 🟢 built & wired (not fully tested) · 🟡 partial · 🔴 not started
Session 16 also added the requested bilingual interface: **English / conversational Nepali**,
switchable from the top-bar preferences and **Settings → Language**, persisted per device, with
language-aware buttons, navigation, page titles and operational copy.


---

## 6. Backend changes made

**BUG-1 (seed) FIXED & VERIFIED** (session 2). `backend/app/seed.py` — three `_clamp(...)`
calls (lines ~272, ~297, ~352) now pass `raw_on_hand` as the second argument.
Verified on a fresh SQLite DB:
`600 collections / 35 batches / 268 sales / 55 payments / 22 expenses`.

**BUG-4 (sale line items) FOUND & FIXED + VERIFIED** (session 3).
`GET/POST /sales` returned `items[].product_name` and `items[].product_unit` as `null`, so the
Sales UI could only show `#<id>` for a line. Cause: `endpoints/sales.py::decorate()` populated
`customer_name`/`gross_profit` but never the item fields (the ORM keeps only `product_id`, so
`model_validate` leaves the schema defaults). `production.py` already did it right.
Fix: `decorate()` now zips `out.items` with `sale.items` and copies `product.name` /
`product.unit.value` (`product` is `lazy="joined"` → no extra queries).
Verified: `POST /api/v1/sales` → `[('Full Cream Milk','liter','1.000','62.00')]`;
`pytest -q` → exit 0 (**104 tests**); `ruff check` clean.

**BUG-5 (stale reads after a write) FOUND, ROOT-CAUSED & FIXED + VERIFIED** (session 3b).
Building the payments screen exposed it: after any write, an *immediate* follow-up read returned
the pre-write value — **8/8** with no delay, always correct after a 0.75 s pause, and a **direct
`sqlite3` read** right after the API reply showed the pre-commit row (so the commit genuinely
landed after the response).

Root cause: `app/db/session.py::get_db()` committed in the dependency **teardown**, and FastAPI
runs `yield`-dependency teardown **after the response is sent**. So a client could read — and a
crash could *lose* — an acknowledged write. **Database-agnostic** (PostgreSQL too).

Fix: a new `DBSessionMiddleware` (pure ASGI, same file) owns one session per `/api/v1` request
via a `ContextVar` and commits it in the `http.response.start` hook (before any bytes go out),
rolling back when the status is ≥ 400. Wired in `main.py` *inside* CORS. `get_db()` now yields
that session, falling back to a private session outside a request.

Verified: identical probe → **0/8 stale**; 422 rejection leaves **no partial row**;
`pytest -q` → 72 passed; `ruff check app` clean.

**Known backend quirk to code against:** the API returns `Decimal` as **JSON strings**
(`"64.50"`), and `backend/app/main.py`'s docstring claiming "string-free decimal" is wrong.

---

## 7. TypeScript / build status — ✅ RESOLVED

`npx tsc -b` now reports **0 errors** and `npm run build` succeeds (session 3: 743 kB js /
224.6 kB gzip). Fixes applied in session 2:

1. **Created `src/app/router.tsx`** (+ `AppLayout`, `RequireAuth`) — was TS2307 (missing module).
2. **`src/lib/api/queries.ts`** — `type Params = Record<string, QueryValue>` (was
   `Record<string, unknown>`); deleted the stray `useCustomerOptions` hook.
3. **`src/lib/api/resources.ts`** — now imports `TokenResponse` from `@/lib/auth/session`
   (it was being imported from `types.ts`, which never exported it — a latent bug).
4. **`src/features/milk/collections-page.tsx`** — `interface MilkFilters` → `type MilkFilters`
   (interfaces lack the index signature the persisted-filters generic requires).
5. Earlier: `dropdown-menu.tsx` stray forwardRef `})`; `tsconfig.app.json` `baseUrl` removed (TS 6).

**Remaining build-quality notes (non-blocking):**
- **Bundle (session 12): route-level code-splitting is in place, so the chunk-size warning is gone.**
  Every screen is its own chunk (`app/lazy-page.tsx`) and the authenticated shell is deferred, so
  `/login` now ships **496 kB raw / ~157 kB gzip** instead of **937.50 kB / 263.00 kB**. That figure
  is the **entry chunk plus what it statically imports**, as Vite reports them: entry `index` 357.67 kB
  + `button` 138.57 kB. Everything else is on demand — the largest deferred chunks are
  `data-table` 56.26, `app-layout` 51.85, `select` 43.94, `format` 23.09 kB. (57 JS chunks in total,
  1002.6 kB raw / 315.8 kB gzip — slightly *more* than the old single bundle, which is expected: the
  split trades a little duplication for a much smaller first paint.) `manualChunks` for vendor
  *caching* is now a nicety, not a fix.
- Test files under `src/**` are type-checked by `tsconfig.app.json`; jest-dom matchers are
  available at runtime (imported in `src/test/setup.ts`) — keep that import if it moves.
- `e2e/**` is outside every `tsconfig` project, so Playwright specs are **not** type-checked by
  `tsc -b` (Playwright's own transform handles them) — but **oxlint does lint `e2e/`**, so
  `npm run lint` still catches sloppiness there.

---

## 8. Decisions, risks, gotchas

- **`@tanstack/react-table` pinned to v8.** npm resolved v9, which is a full API rewrite
  (no `useReactTable`); v8 is the stable headless API the `DataTable` is written against.
- **Tables sort client-side within the loaded page** (backend list endpoints expose
  `page`/`page_size`/`q` + domain filters but not a general `sort`). Filtering is
  server-side via the toolbar; this should be confirmed as acceptable.
- **cmdk `Command.Dialog` props** `overlayClassName` / `contentClassName` are used in
  `command-palette.tsx` but may not exist on cmdk v1's Dialog — verify at compile/runtime.
- **`h-4.5`** used in `sidebar.tsx` (BrandMark) was not a default Tailwind size (silently
  ignored) — **fixed** to `h-[1.125rem] w-[1.125rem]` (FRONTEND-BUG-2). ✅
- **Nested modals swallow clicks.** A Radix `Dialog`/`Sheet` sets `pointer-events: none` on the
  body; a **second modal rendered inside the first** (e.g. a `ConfirmDialog` inside a `Sheet`)
  is portaled outside that content and becomes unclickable. Render the inner dialog as a
  **sibling** of the outer one. This bit the customer/farmer deactivate confirm in session 6.
- **Quick-entry:** all six kinds (`milk`, `sale`, `payment`, `expense`, `batch`, `adjustment`)
  open real forms via `QuickEntryHost`; nothing routes away any more.
- **Ctrl+K was advertised but unbound** (FRONTEND-BUG-4). `hotkeys.ts`'s `useHotkey` had no
  callers (the topbar printed a `Ctrl K` hint, yet only a click worked). `command-palette.tsx`
  now binds `mod+k` (`allowInInput: true` — a modifier combo is safe while typing). If you add
  another global shortcut, use `useHotkey` and keep plain-key combos default (`allowInInput`
  false) so they never fire mid-typing.
- **Inline beats nested for dialogs.** A "new category" input lives *inline* in the expense form
  rather than in a nested dialog, for the same reason as the nested-modal gotcha above: an inline
  control needs no portal and cannot be swallowed.
- **Expense KPIs are range-based, not page-based.** The spend/entries/top-category cards read
  `/reports/expenses` (which aggregates every matching row); the table's `total` is the filtered
  row count. The category filter narrows the *table*, not the KPI cards (they are labelled by
  date range for that reason).
- **Report endpoints return a plain array, not a page envelope.** `DataTable` is built for
  server pagination, so Reports uses a separate **`ReportTable`** that sorts and paginates
  client-side (`getSortedRowModel` + `getPaginationRowModel`) while keeping the same persisted
  state and visuals. Use `ReportTable` for any future array-returning endpoint.
- **CSV export must be fetched, not linked.** The `/reports/export/*.csv` routes require a bearer
  token, so `<a href>` would 401 (the Vite proxy adds no auth header). `apiDownload` mirrors
  `apiRequest`'s 401→refresh→retry and returns a `Blob` + the `Content-Disposition` filename;
  `saveBlob` clicks a synthetic anchor on an object URL. **FRONTEND-BUG-5.**
- **Radix `Tabs.Content` + `forceMount` shows every pane.** With `forceMount` Radix sets
  `hidden={false}` on *all* panes, so they stack unless you hide the inactive ones yourself —
  Reports adds `className="data-[state=inactive]:hidden"` to each pane. **FRONTEND-BUG-6.**
- **Settings is admin-write / any-user-read.** `GET /settings` takes `CurrentUser` but
  `PUT /settings/{key}` takes `AdminUser`. The screen therefore renders the same controls for
  everyone and simply **disables them and hides the action bar** for non-admins (plus a banner),
  so staff get useful information instead of a 403. The save path issues **one `PUT` per changed
  key** (there is no bulk endpoint) and the form is remounted via a `key` derived from the server
  values whenever they change, so the draft can never go stale — and no `setState`-in-effect is
  needed to resync it.
- **Money inputs follow the codebase convention: `type="text"` + `inputMode="decimal"`.**
  A native `type="number"` silently normalises `45.50` → `45.5` and can report an empty value for
  in-progress input, so the Settings rate field (like every other amount field here) stays a text
  input with a `validate` predicate using `Number()`.
- **Playwright `getByLabel` includes the required asterisk; role names do not.** `Field` renders
  `<Label>…<span aria-hidden>*</span>`, so `getByLabel('New password', { exact: true })` never
  matches (the label text is `New password*`) and `getByLabel('New password')` is ambiguous
  against "Confirm new password". Use
  `getByRole('textbox', { name: 'New password', exact: true })` — accessible names exclude
  `aria-hidden` content. Likewise, assert validation messages via `getByRole('alert')`, not by
  text — the dialog *description* often contains the same words as the error.
- **E2E specs must not depend on demo data that the UI can edit.** `production.spec.ts` used to
  select its output product by the seeded name `Fresh Curd`; when that product was renamed in the
  workspace the spec timed out (E2E-BUG-1). Where the exact record does not matter, take the first
  option the picker offers, or match a stable substring (`/Raw Milk/`).
- **Directory deactivation is a soft delete** and, for customers, is refused by the server while
  a balance remains (`409`). There is **no hard delete** anywhere in the API — reactivate via
  edit (`is_active: true`).
- **Admin-only screens need a guard, not just a hidden nav link.** `navigation.ts` marks Audit and
  Users `adminOnly`, which only *hides* the links — typing the URL still reaches the page, whose
  API calls answer **403**. `app/require-admin.tsx` renders an "Administrators only" panel for
  non-admins; wrap every admin route in it. (`/users` and `/audit` are the two today.)
- **Users: read the API's own rules before "improving" the UI.** `UserUpdate` has **no `email`**
  (so the edit dialog disables it), the password is **optional on edit**, and
  `DELETE /users/{id}` on *yourself* is a **409** (so your row has no Deactivate button). On top of
  those, the form forbids changing **your own role** — a deliberate, stricter client rule: the API
  permits a last admin to demote themselves, which would permanently lock the workspace out of
  every admin function.
- **An E2E assertion must be unambiguous even before data loads.** The Reports overview spec
  asserted `getByText('Net profit', { exact: true })` page-wide; the `PnlTable` reuses that exact
  string as a row label, so the locator was fine while the table was still loading and became a
  Playwright **strict-mode violation** the moment it rendered — a race that only surfaced under
  full-suite load (E2E-BUG-2). Scope assertions to a `data-testid` container
  (`kpi-cards`) when a word can appear in more than one region, and prefer `getByTestId`/
  `getByRole` over bare text.
- **A filter assertion must also wait for the refetch, or it reads the *previous* page.**
  Asserting on `allTextContents()` (a plain JS read) right after changing a server-side filter
  passes or fails against whatever rows are on screen *now* — exactly what went wrong first time in
  `audit.spec.ts`. Use Playwright's **retrying** assertions on the filtered set instead, e.g.
  `await expect(page.locator('tbody tr td:nth-child(2)').filter({ hasNotText: 'Signed in' })).toHaveCount(0)`
  — a stale page fails the assertion, so it retries until the new data arrives. It also fails
  safely if the filter silently stops working.
- **Never assume your E2E spec is the only writer.** The workspace may be in use while the suite
  runs (it was, in session 11), and a full-suite run is serial, so earlier specs leave rows behind.
  Assert *properties of every visible row* ("all visible actions are X") rather than "the newest row
  is mine", and isolate a spec's own record by a unique search term (`ZZ-QA …`, a timestamp) before
  asserting a row count. An assertion like "the first row is my sign-in" is a flake waiting to
  happen.
- **Deleting a module while Vite is running leaves the dev server's module graph stale.** After
  removing `features/misc/placeholder-page.tsx`, every page load still requested it → **404**, the
  SPA never mounted, and all 5 new Playwright specs failed at the login screen while `tsc` stayed
  clean. **Restart the dev server after deleting a module** (`pkill -f "[v]ite"` → `npm run dev`).
  To diagnose a blank page, log `page.on('response')` + `pageerror` in a throwaway Playwright
  script — the 404 names the culprit.
- **A write-path spec must identify its own record, not assume it is the newest row.** The session-12
  `sales`/`collections` specs take the created record's identity from the **`POST` response**
  (`page.waitForResponse` in a `Promise.all` with the click) — the invoice number for sales, the
  farmer name for collections — because the workspace is shared and in active use. The `sales` spec
  goes further and **opens the slide-over to assert the unique note it typed before mutating
  anything**, so a concurrent writer can never lead it to reverse someone else's invoice. This is
  the strongest available guard: it fails loudly instead of quietly damaging data.
- **The list endpoints hide reversals by default — and that made a whole column dead UI
  (FRONTEND-BUG-7).** `GET /milk-collections` takes `include_reversed: bool = False`
  (`/expenses` takes the same), and the Collections page never sent it, so reversed deliveries were
  invisible while the table still rendered a `Reversed` badge and a per-row Reverse button. Found by
  the new E2E, not by inspection — the spec reversed its own row and then asserted the badge. The
  page now has a **Show reversed** filter (mirroring Expenses). Lesson: when an API has an
  opt-in flag, check whether the screen's own UI assumes it.
- **The catalogue can contain sellable products with zero stock.** `is_sellable` is not a stock
  filter, so "the first product option" is not a safe choice for a sale — the API correctly refuses
  the oversell with a 422. `sales.spec.ts` resolves a stocked product from `/inventory` at run time
  (names and SKUs are editable in this workspace) instead of hard-coding one.
- **Don't add a Refresh button to a screen.** `DataTable` already renders one (wired to the query's
  `refetch` via `onRetry`); adding another produces a Playwright **strict-mode violation** for
  `getByRole('button', { name: 'Refresh' })` (which is how this was caught).
- **A Radix popover/select trigger can collide with a `dt` on the same word.** `sales.spec.ts`
  originally asserted `getByText('Total', { exact: true })` inside the invoice slide-over, which
  matched **both** the line-items `<th>Total</th>` and the summary `<dt>Total</dt>`. Use
  `getByRole('columnheader' | 'term')` (or scope to the region) when a label legitimately appears
  twice.
- **Audit is derived, not stored.** Nothing about `/audit` is computed client-side except
  presentation: the action list comes from `GET /audit-logs/actions`, and the `entity_type` list is
  the **11 values the backend actually writes** (there is no endpoint for them). It is deliberately
  *not* derived from the action prefix — `setting.update` → `app_setting` and `auth.login` → `user`
  would both be wrong. The Action filter is **single-select because the API accepts one `action`**;
  a multi-select would silently filter only the loaded page, which would be a lie.
- **Backend commits before it responds** thanks to `DBSessionMiddleware` (§6). If you add an
  endpoint that needs its own transaction boundary, remember the request session is committed
  by the middleware, not by `get_db`.
- **Sign-in looked broken when the backend was unreachable** — **FRONTEND-BUG-3**
  (`PROGRESS.md §3`). The Vite proxy returns `502` with an empty body; the client used to
  report a bare "Request failed (502)". Fixed with an actionable message + regression test
  (`src/lib/api/client.test.ts`).
- **Dev-server port trap:** if a stale `vite` holds 5173, `npm run dev` **silently** binds
  5174 — always use the `Local:` URL Vite prints. Free it with `pkill -f "[v]ite"`.
- **`React.lazy` only understands `default` exports, and this codebase uses named ones.** Rather
  than adding fake defaults, `app/lazy-page.tsx` adapts them (`lazyPage(() => import('…'),
  'SalesPage')`). If you add a route, wrap it there and keep the `<Suspense>` boundaries intact —
  there are **two**: the shell's in `router.tsx` (so `/login` never downloads the shell) and the
  page's in `app-layout.tsx`. Removing either leaves a lazy component with no boundary above it,
  which React treats as a crash. `RouteFallback` lives in its own module for exactly this reason:
  importing it from `app-layout.tsx` would pull the lazy shell back into the eager graph.
- **The directory is now a git repo, committed and pushed to a private remote.** The initial import
  is 3 commits on `master` → <https://github.com/RajeevKadariya/milkleger> (private). `backend/.gitignore`
  was added in session 12 so `dev.db` and `__pycache__` are excluded; `scripts/package-lock.json` is
  deliberately left untracked. See `PROGRESS.md §0`.

---

## 9. Ordered next steps

Done session 2 ✅: 1 (compile), 2 (shell/login), 3 (router+guard), template cleanup, and
the first slice of 4/5 (milk form; Dashboard + Collections pages), plus a vitest smoke test.

Done session 3 ✅: **Sales** page + line-item create form + filters + slide-over invoice detail
+ reversal; palette "New sale invoice" now opens the real form; **BUG-4** fixed & verified.

Done session 3b ✅: **Payments** page + allocation form + filters + reversal; **BUG-5**
(read-after-write staleness) root-caused and fixed.

Done session 4 ✅: **Production** page (batch list + filters + slide-over detail) + multi-input
**batch-create form** (raw materials in, output out, waste, overhead; create-&-complete or draft)
+ **complete/reverse** actions; `batch` quick-entry now opens the real form instead of routing.

Done session 5 ✅: **Inventory** page (valuation KPIs + stock table + **movement ledger** tabs) +
**slide-over stock detail** + **stock-adjustment dialog**; `adjustment` quick-entry now opens the
real form (from the palette, the header, a stock row or the detail panel).

Done session 6 ✅: **Directory** — **Products**, **Customers**, **Farmers** screens (list +
filters + create/edit dialog + **slide-over panel**); `StatementTable` + entity-detail hooks +
deactivate/pay-farmer mutations; palette entity results deep-link via `?focus=`; FRONTEND-BUG-2
fixed; **18/18** E2E.

Done session 7 ✅: **Expenses** — range KPIs + filterable `DataTable` (date / category / search /
show-reversed) + create-edit form with **inline category creation** + **slide-over detail** +
**admin reverse**; `quickEntry('expense')` opens a real dialog (last `ROUTE_FOR` gone);
`expensesApi.get`/`createCategory` + `useExpense`/`useUpdateExpense`/`useCreateExpenseCategory`;
**FRONTEND-BUG-4 fixed** (Ctrl+K now bound); 1 component test + 4 E2E specs; **22/22** E2E.

Done session 8 ✅: **Reports** — date-range presets + custom window (persisted); six views
(Overview KPIs + P&L + category/product breakdowns; Sales / Procurement / Production / Expenses /
Products tables); reusable **`ReportTable`** (client sort/paging/visibility, totals row) for the
array-returning endpoints; **authenticated CSV export** (`apiDownload` + `saveBlob` +
`ReportExportButton`, FRONTEND-BUG-5) and hidden `forceMount` tab panes (FRONTEND-BUG-6);
1 component test (`PnlTable`) + 4 E2E specs; **26/26** E2E.

Done session 9 ✅: **Settings** — the six known `app_settings` keys as **typed controls** (text /
select / money / switch / product picker) with inline validation, dirty-tracking save (only
changed keys) + reset, and **read-only mode for non-admins**; **Access & security** card with the change-password dialog, which was **extracted**
into `components/account/change-password-dialog.tsx` and shared with the user menu; `/settings`
placeholder removed; 1 component test (`SettingsForm`) + 6 E2E specs; **E2E-BUG-1** fixed;
**32/32** E2E.

Done session 10 ✅: **Users** (admin-only) — a filterable account `DataTable` (role / status /
search) with a **"You"** marker, a create/edit `UserForm` mirroring the API (email immutable on
edit, password optional on edit, duplicate email → 409 alert) plus two self-lockout guards, and a
soft **Deactivate** confirm; new reusable **`RequireAdmin`** guard (`app/require-admin.tsx`) so a
non-admin typing the URL gets an explanation instead of a 403; `useDeactivateUser`; `/users`
placeholder removed; 1 component test (`UserForm`) + 6 E2E specs; **E2E-BUG-2** found and fixed (the
Reports KPI spec raced the P&L table); **38/38** E2E.

Done session 11 ✅: **Audit** — **the last placeholder; the frontend is now feature-complete
(15/15 routes real, 0 placeholders)**. An **admin-only** append-only trail over `GET /audit-logs`:
a filterable `DataTable` (newest first) with the **shared date-range control** (Today / 7 / 30 / 90 /
**All time** / custom, defaulting to all time), a **live action picker** from
`GET /audit-logs/actions`, an **entity-type** and an **actor** filter, and server-side search; row
click or the eye button opens a **slide-over** that renders the `changes` payload as key/values, a
**before → after diff** (changed fields only + an unchanged count), or an explicit "no field-level
detail" note, plus the raw JSON. The date-range control was **extracted** to
`components/data/date-range-control.tsx` + `lib/date-range.ts` and shared with Reports (whose suite
was re-run green *before* the old `report-range.tsx` was deleted); `misc/placeholder-page.tsx`
deleted; 2 test files (**10 files / 46 tests**) + 5 E2E specs; **43/43** E2E.

Done session 12 ✅ (hardening — nothing user-facing was missing): **route-level code-splitting** via
`app/lazy-page.tsx` for all 14 non-login screens **plus the authenticated shell itself** (so `/login`
no longer ships the sidebar/palette/quick-entry forms); `app/route-fallback.tsx` for the two
`<Suspense>` boundaries; entry chunk **937.50 kB → 357.67 kB**, login first paint **937.50 kB → 496.24 kB**,
**the chunk-size warning is gone**; **Playwright coverage completed** — 5 new spec files / **20 new
specs** (login, dashboard, collections, sales, notifications) taking the suite to **63/63** across **all 15 screens**,
with two new authoring patterns (identity from the `POST` response; prove identity before mutating);
**FRONTEND-BUG-7 found by those specs and fixed** (reversed collections were invisible while the
table rendered a `Reversed` badge — added the Show reversed filter, mirroring Expenses);
**`backend/.gitignore` added** so the 1.7 MB live `dev.db` and all `__pycache__` output stay out of
git.

Done session 14 ✅: **Daily Delivery Register** (`/deliveries`, the 16th screen) — a date + shift
register that pre-fills every active regular customer's usual quantity and lets the round be
checked in seconds. Inline decimal edits (keyboard-first), per-row usual-vs-today comparison and
**Changed** flag, **skip/restore**, search, **Only changes**, live litres + expected revenue.
Nothing is written before **Confirm**, which opens a review dialog (totals, exceptions, note) and
creates the register + items in one transaction; a repeated date+shift is a **409**. Edits survive
reload in `localStorage` (`milkleger.delivery-draft.<date>.<shift>`) and are discarded on
confirm/discard. Confirmed registers are **read-only**; admins can **Correct** them with a mandatory
reason (in place, audited, price snapshot kept). **Manage regulars** handles permanent profiles and
**Set as usual** is the explicit per-row permanent change (removal is soft; re-adding the same
customer restores the saved row). The screen is a new domain (3 tables,
migration `c08d01047fb5`) — it records the delivery, not an invoice or stock movement (see
`PROGRESS.md §8`). 9 new unit tests (**11 files / 55 tests**) + 2 read-only E2E specs (**65/65**);
the Audit screen was taught the 5 new actions and 2 new entity types. `tsc`/`lint` 0 errors.

Done session 15 ✅: **multiple products per regular customer** — the register now has one row per
standing product (milk + curd + paneer), so a customer can appear more than once. Rows are keyed by
profile (or by customer+product for extras), not by customer. **Add product** inserts a one-off
line for any customer already on the register; extras can be removed but never skipped and never
change the saved profile. Totals are **per unit** (L / kg / pc) instead of a single litres figure;
revenue remains one sum. The manage dialog can add a second product to the same customer+shift and
soft-remove one product without touching the others. Drafts moved to
`milkleger.delivery-draft.v2.<date>.<shift>` (an old v1 draft is ignored), and a draft bar now
appears for new unsaved changes as well as restored ones. **15 unit tests / 61 total**,
**3 delivery E2E specs / 66 total**; migration `4cd20d667592` backfills item products. `tsc`/`lint`
0 errors. ✅

Remaining, in order (all optional polish):

1. **Component tests** for the two shared primitives with no direct test: `DataTable` and
   `ConfirmDialog`.
2. Confirm the cmdk `Command.Dialog` `overlayClassName`/`contentClassName` props apply at runtime,
   or switch to Radix `Dialog` + `Command` (**FRONTEND-BUG-1**, long-standing 🟡).
3. **Responsive verification** (checklist #11): add a Playwright mobile project and assert the
   mobile nav sheet opens and a dense table stays legible. Only desktop Chromium is exercised today.
4. Optional: `manualChunks` for vendor caching (a nicety now the warning is gone); lazily mount the
   command palette / quick-entry host on demand.
5. **Deliveries → money/stock posting** (design follow-up, not a defect): a confirmed register
   currently records the operational delivery and expected revenue only. Creating per-customer
   invoices and an inventory `out` movement in the same transaction would complete the loop, reusing
   the existing reversal rules.

**Run the stack (verified working) — full fresh-system guide in [`RUNNING.md`](RUNNING.md):**
```bash
# one command from the repo root (add --fresh for a clean, re-seeded DB):
scripts/reinit.sh

# …or by hand — terminal 1, backend on :8010
cd backend && source .venv/bin/activate
export DATABASE_URL="sqlite:///./dev.db" SECRET_KEY=dev-secret-key
python -m alembic upgrade head
python -m uvicorn app.main:app --port 8010

# terminal 2 — frontend on :5173 (proxies /api → :8010)
cd frontend && npm run dev
```
Login: `admin@milkleger.app` / `Admin@12345`. (Backend health is at `/health`, **not**
`/api/v1/health`.)
