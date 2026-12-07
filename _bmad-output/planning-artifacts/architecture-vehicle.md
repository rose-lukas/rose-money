---
name: Rose Vehicle
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: 'Functional core / imperative shell, layered inside one app module (pure domain in src/lib/vehicle, Supabase + server actions as the shell)'
scope: 'Rose Vehicle Phase 1 (PRD FR-1..FR-25) inside the existing Next.js 16 + Supabase Rose shell; Phase 2 only as additive constraints'
status: final
created: 2026-12-04
updated: 2026-12-04
binds: [FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-18, FR-19, FR-20, FR-21, FR-22, FR-23, FR-24, FR-25]
sources:
  - _bmad-output/planning-artifacts/prds/prd-finance-2026-12-04/prd.md
  - _bmad-output/planning-artifacts/prds/prd-finance-2026-12-04/addendum.md
  - _bmad-output/planning-artifacts/vehicle-app-plan.md
  - supabase/migrations/003_multi_account.sql, 004_freezer.sql
  - src/app/(rose)/freezer/*, src/lib/apps/registry.tsx, src/lib/account.ts, src/lib/format.ts
companions: []
---

# Architecture Spine — Rose Vehicle

## Design Paradigm

**Functional core, imperative shell.** All decisions (odometer acceptance, service status, accumulated km, part chains, validation) are pure functions in `src/lib/vehicle/`. Persistence and request handling are a thin shell that loads rows, calls the core, and writes results. Postgres enforces data invariants (RLS, FKs, CHECKs, triggers); TypeScript never re-implements them as the only guard.

| Layer | Location | May import |
| --- | --- | --- |
| Domain core (pure) | `src/lib/vehicle/*.ts` (+ `*.test.ts`) | nothing but other core files and the TS stdlib |
| Data adapters | `src/lib/vehicle/db/*.ts` | core, `@/lib/supabase/server` |
| Shell: routes + actions | `src/app/(rose)/vehicle/**` | core, db adapters, components, `@/lib/account`, `next/*` |
| UI | `src/components/vehicle/**` | core (types, format, catalog), React, `@/components/ui` |

```mermaid
graph LR
  Routes["app/(rose)/vehicle (pages, actions.ts)"] --> UI["components/vehicle"]
  Routes --> DB["lib/vehicle/db"]
  Routes --> Core["lib/vehicle (pure core)"]
  UI --> Core
  DB --> Core
  Core -. "imports nothing external" .-> X(("no supabase / next / react / Date.now"))
```

## Invariants & Rules

### AD-1 — Pure core is the only home of vehicle logic `[ADOPTED: plan §3]`

- **Binds:** FR-3, FR-9, FR-12, FR-15, FR-17, FR-22, FR-25; all of `src/lib/vehicle`.
- **Prevents:** the dashboard and the Tires/History screens computing the same figure two ways; logic that cannot be unit-tested.
- **Rule:** Files in `src/lib/vehicle/` (outside `db/`) import no `@/lib/supabase/*`, `next/*`, `react`, or `@/components/*`, and never call `new Date()` / `Date.now()`; "today" is an injected `today: string` argument. Enforced with an ESLint override scoped to that folder: `no-restricted-imports` (incl. `**/db/**`, which only routes and `db/` itself may import) and `no-restricted-syntax` banning `new Date()` with no arguments and `Date.now()`. Components may additionally import `formatCurrency` from `@/lib/format` for display only; "today" reaches client components as a server-passed prop. Any figure shown in more than one place (status, accumulated km, km since rotation, last-done) comes from one exported function. Domain types live in `src/lib/vehicle/types.ts` (camelCase DTOs); `src/components/vehicle/types.ts` holds UI-only prop types and re-exports nothing from the DB. (Deliberate deviation from plan §3, which put shared types in components, because lib must not import components.)

### AD-2 — Tenancy: `account_id` on every row, freezer-style RLS, composite FKs

- **Binds:** all tables, views, RPCs, FR-1 ("visible only to the owning household").
- **Prevents:** cross-account reads via views/RPCs; a child row pointing at another account's vehicle; policy drift between tables.
- **Rule:**
  1. Every `vehicle*` table has `account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE`, `ENABLE ROW LEVEL SECURITY`, and the single policy `FOR ALL USING (account_id IN (SELECT user_account_ids())) WITH CHECK (same)` (identical to `004_freezer.sql`; no join-through-parent policies).
  2. `vehicles` has `UNIQUE (id, account_id)`; every child declares `FOREIGN KEY (vehicle_id, account_id) REFERENCES vehicles (id, account_id)`. Grandchildren (installations, readings, DTCs) also carry `vehicle_id`/`account_id` and reference their parent with a composite FK that includes `vehicle_id` (e.g. `(tire_set_id, vehicle_id) → vehicle_tire_sets (id, vehicle_id)`).
  3. Views are created `WITH (security_invoker = true)`. RPC functions are `SECURITY INVOKER`, `SET search_path = public`, with `EXECUTE` revoked from `anon`; they derive `account_id`/`vehicle_id` from the referenced row, never from parameters. No new `SECURITY DEFINER` function.
  4. Every parent referenced by a composite FK also declares `UNIQUE (id, vehicle_id)` (tire sets, maintenance, parts, issues, tire installations as needed). Nullable links use the column-list form `ON DELETE SET NULL (<fk_col>)` (PG ≥ 15) so `vehicle_id`/`account_id` are never nulled; owned children use `ON DELETE CASCADE`.
  5. Actions set `account_id` from `getUserAccountId()` (existing convention) and the vehicle comes from an explicit `vehicle_id` argument checked by RLS + composite FK; RLS is the authorization, never the cookie. Vehicle queries are scoped `.eq("account_id", await getUserAccountId())` so reads and writes use the same membership.
  6. Table names are prefixed `vehicle_` (except `vehicles`) because `expenses` already belongs to Money.

### AD-3 — Units, money, and calendar dates are fixed and named in the schema

- **Binds:** all tables, all formatting, FR-5, FR-15, FR-19, FR-20.
- **Prevents:** unit ambiguity; float money; off-by-one dates from `new Date("YYYY-MM-DD")` parsed as UTC; "today" differing between server and client.
- **Rule:** Distance is integer km in `*_km INT CHECK (>= 0)`; there is no units column. Money is `*_cad NUMERIC(10,2) CHECK (>= 0)`; NULL or 0 means "no cost". Calendar dates are `DATE` columns named `*_on` and travel as `"YYYY-MM-DD"` strings in the core, never as `Date`. "Today" is the America/Toronto calendar date (same zone as `getCurrentYearMonth` in `src/lib/format.ts`), computed once in the shell and passed in. Month arithmetic is `addMonths(isoDate, n)` with end-of-month clamp (Jan 31 + 1 month = Feb 28/29). Display uses `formatCurrency` (CAD) from `src/lib/format.ts`, plus `formatKm` and `formatCalendarDate` from `src/lib/vehicle/format.ts`. Do not pass bare ISO dates to `formatDate` in `src/lib/format.ts` (it parses in local time and shifts the day in the browser). Money totals are aggregated in SQL (AD-9), never summed in TS.

### AD-4 — Odometer: per-record readings; vehicle current = highest accepted

- **Binds:** FR-3, FR-5, FR-8, FR-11, FR-16, FR-21; SM-2.
- **Prevents:** a second odometer source of truth; a code path that forgets to raise current; silent regression from a typo; deleting a record lowering the odometer.
- **Rule:**
  - Each record stores its own reading: `odometer_km` (maintenance, rotations, issues), `installed_odometer_km` / `removed_odometer_km` (installations), `installed_odometer_km` / `replaced_odometer_km` (parts). Required on maintenance, rotations and installations; optional (NULL) on parts and issues. There is no `odometer_readings` table.
  - `vehicles.current_odometer_km` is maintained by one generic trigger function `vehicle_bump_odometer()` attached to every record table as `AFTER INSERT OR UPDATE OF <reading cols>` with `WHEN (NEW.<col> IS DISTINCT FROM OLD.<col>)` (one trigger per reading column; the column name is passed via `TG_ARGV` and read with `to_jsonb(NEW)->>TG_ARGV[0]`): `UPDATE vehicles SET current_odometer_km = GREATEST(current_odometer_km, <reading>) WHERE id = NEW.vehicle_id` (NULL readings are ignored). Editing unrelated fields never re-raises it; deletes never lower it. Actions do not bump it themselves.
  - The only code path that can lower it is the dashboard "Set odometer" action (FR-3), which writes `UPDATE vehicles SET current_odometer_km = $new WHERE id = $id AND current_odometer_km = $expected` (zero rows → re-prompt with the fresh value) and only after confirmation.
  - Every action that writes a reading — including those calling RPCs (`vehicle_install_tire_set`, `vehicle_replace_part`) — runs `evaluateOdometer` first; RPCs themselves do not handle confirmation.
  - Regression guard is `evaluateOdometer(current, proposed) → { kind: 'ok' | 'raises' | 'regression' }` (pure). On `regression` the action returns `{ needsConfirm: 'odometer_regression', currentKm }` and writes nothing until re-submitted with `confirm_regression=1`. A confirmed lower reading on a record is stored as entered and leaves `current` unchanged; a confirmed lower dashboard value becomes the new `current`.
  - Defaults: form odometer prefills with `current_odometer_km`.

### AD-5 — Service catalog: Maintenance Type (6) × Service Key (finer subtype)

- **Binds:** FR-5, FR-6, FR-13, FR-14, FR-15, FR-4 ("last per Service Type"); PRD OQ-2.
- **Prevents:** intervals that cannot match entries; two screens grouping entries differently; subtype lists scattered across forms.
- **Rule:** `src/lib/vehicle/catalog.ts` is the single definition of keys. `vehicle_maintenance` stores `service_type` (DB CHECK: `oil_change, brakes, fluids, repair, inspection, other`) **and** `service_key TEXT NOT NULL`. Actions derive `service_type` from `service_key` via the catalog (the client never supplies the type); `service_key` is validated against the catalog in the action, not by a DB CHECK (list may grow without a migration). One entry has exactly one key. An interval matches entries by exact `service_key`, plus optional catalog `credits` (a key may also credit others). `tire_rotation` is a catalog key whose source is `vehicle_tire_rotations`, not maintenance.

  | service_key | service_type | default km / months |
  | --- | --- | --- |
  | oil_change | oil_change | 8000 / 6 |
  | tire_rotation (source: rotations) | — | 8000 / 6 |
  | brake_inspection | brakes | 16000 / 12 |
  | brake_pads, brake_rotors (credit `brake_inspection`) | brakes | none |
  | brake_fluid | fluids | 60000 / 36 |
  | transmission_fluid | fluids | 100000 / 60 |
  | coolant | fluids | 120000 / 60 |
  | other_fluid | fluids | none |
  | general_inspection | inspection | 20000 / 12 |
  | battery_check | inspection | — / 24 |
  | cabin_air_filter | other | 20000 / 12 |
  | engine_air_filter | other | 40000 / 24 |
  | wiper_blades | other | — / 12 |
  | spark_plugs | other | 100000 / 72 |
  | repair | repair | none |
  | other | other | none |

  `DEFAULT_SERVICE_INTERVALS` (the 12 rows with defaults, from the addendum) is a TS constant and the only source of defaults; migrations seed nothing. Seeding is idempotent (`ON CONFLICT (vehicle_id, service_key) DO NOTHING`) and runs on vehicle creation **and** whenever `loadDashboard`/`loadIntervals` finds missing default rows (covers vehicles created before the intervals migration); "Reset to default" upserts from the constant. "Add interval" = enable/add a catalog key that has no row. Maintenance forms list only keys with a non-null `service_type` (never `tire_rotation`).

### AD-6 — Service status is a pure read-time function; nothing is scheduled

- **Binds:** FR-4, FR-12, FR-14, FR-15; SM-3; PRD "no reminders".
- **Prevents:** stored/stale status; cron or notification machinery creeping in; dashboard and intervals screen disagreeing.
- **Rule:** `computeServiceStatus({ interval, lastDone, currentKm, today }) → { status, dueKm, dueOn, remainingKm, remainingDays, bindingBy }` and `overallStatus(statuses)` live in `service-status.ts`; `pickLastDone(key, maintenance, rotations)` picks the latest matching record (by date, then odometer, then created_at); `lastPerServiceType(maintenance)` serves the dashboard's "last per Service Type" list (FR-4) from the same ordering. Semantics:
  - `dueKm = lastKm + intervalKm`, `dueOn = addMonths(lastOn, intervalMonths)`; either may be absent; at least one interval dimension is required (DB CHECK).
  - Dimension is **overdue** when strictly past (`currentKm > dueKm` or `today > dueOn`); **due soon** when not overdue and `remainingKm <= 10% × intervalKm` or `remainingDays <= 30`; else **ok**. Item status = worst across its dimensions ("whichever comes first"). Thresholds are named constants in `catalog.ts`. `[ASSUMPTION]` the PRD's "10% of the interval (or 30 days)" is read as 10% for km and 30 days for months.
  - No matching record → `no_record` (never overdue). Disabled intervals are skipped.
  - Overall = worst of `overdue > due_soon > ok` among intervals that have a record; `no_record` is ignored; all `no_record` → `no_record`.
  - Rotation baseline is the latest Tire Rotation for the **vehicle** (any set), PRD-literal; `kmSinceLastRotation` and the status share this one baseline function. `[ASSUMPTION]` revisit set-aware baseline after first winter swap.
  - Loading: read minimal columns (`service_key, service_type, performed_on, odometer_km, created_at`) for the vehicle and reduce in TS; no DB view for status.

### AD-7 — Tires: sets, installations, derived accumulated km

- **Binds:** FR-7..FR-12; UJ-2.
- **Prevents:** two installed sets; stored accumulated km that drifts; tire rows pointing at the wrong vehicle; non-atomic swaps.
- **Rule:**
  - `vehicle_tire_installations` is the only record of "on the car": `installed_on`, `installed_odometer_km`, nullable `removed_on` / `removed_odometer_km` (both-or-neither CHECK; `removed_odometer_km >= installed_odometer_km`). A partial unique index `ON (vehicle_id) WHERE removed_on IS NULL` guarantees at most one installed set. "Active set" = the set with the open installation.
  - Install/swap is one RPC `vehicle_install_tire_set(p_tire_set_id, p_on, p_odometer_km, p_remove_current boolean)`: it first locks the vehicle row (`SELECT … FOR UPDATE`), then closes the open installation at the same date/odometer, then inserts. It raises named exceptions the action maps to messages (`TIRE_ODO_LOWER`, `TIRE_SET_ARCHIVED`, `TIRE_ALREADY_ON`, `TIRE_OTHER_ON` when `p_remove_current` is false). Installations also have `CHECK (removed_on >= installed_on)`. Remove-only is a plain update of the open row.
  - "Active set" (the default `tire_set_id` for a new rotation) is computed only by `getActiveSet()` in `db/queries.ts`, called by the rotation action and the dashboard.
  - Accumulated km is never stored: `accumulatedKm(installations, currentKm) = Σ max(0, (removed_odometer_km ?? currentKm) − installed_odometer_km)` (pure, in `tires.ts`). Tire sets are archived (`archived_at`), never hard-deleted by the app, so history survives.
  - `vehicle_tire_rotations.tire_set_id` is nullable (default = active set at save time); rotations carry pattern (CHECK `front_to_back, cross, side_to_side, other` — `[ASSUMPTION]` list) and free-text `location`. No per-tire position map (PRD overrides plan §5 story 3.5). Tread readings: `vehicle_tire_readings(measured_on, depth_mm NUMERIC(3,1))`; change-from-previous is `treadDeltas()` (pure).

### AD-8 — Parts: replacement chain with atomic replace

- **Binds:** FR-16..FR-18, FR-23.
- **Prevents:** forked or cyclic chains; a replaced part with no replacement odometer; km-lasted computed differently per screen.
- **Rule:** `vehicle_parts.replaces_part_id` self-FK (composite with `vehicle_id`), `UNIQUE (replaces_part_id)` so each part is replaced at most once; `status IN ('installed','replaced')`, `replaced_on` set iff replaced (CHECK); `replaced_odometer_km` may be NULL. Replace is RPC `vehicle_replace_part(p_old_id, …new part fields…)`: locks the old part, inserts the new part and marks the old one replaced with the new part's install date/odometer in one transaction. `buildPartChain()` and `partLifetimeKm()` (pure, `parts.ts`) are the only chain/lifetime logic; lifetime is `null` when either odometer is NULL. `maintenance_entry_id` is nullable, `ON DELETE SET NULL`.

### AD-9 — Expenses: cost lives on its source row; one ledger view, no copies

- **Binds:** FR-5, FR-16, FR-19, FR-20; SM-C1.
- **Prevents:** double entry; drift between an entry's cost and a copied expense row; totals computed from different sources on dashboard vs expenses page.
- **Rule:** The amount is stored once, on its source: `vehicle_maintenance.cost_cad`, `vehicle_parts.cost_cad`, or `vehicle_expenses.amount_cad` (standalone only: tools/other/etc.). No expense rows are created for maintenance or parts. `vehicle_expense_ledger` (view, `security_invoker`) is the only expense read model: `UNION ALL` of the three sources where cost > 0, with columns `account_id, vehicle_id, source_type ('maintenance'|'part'|'standalone'), source_id, category, amount_cad, spent_on, vendor, description`. Category rule (fixed in the view): maintenance → `repair` if `service_type = 'repair'` else `maintenance`; part → `parts`; standalone → its own CHECKed category (`maintenance, parts, repair, tools, other`). Editing/deleting the source changes the ledger automatically (satisfies FR-19 without sync code). Branch column mapping is fixed — `spent_on`: maintenance `performed_on`, part `installed_on`, standalone `spent_on`; `vendor`: maintenance `vendor` (NULL when DIY), part `vendor`, standalone `vendor`; `description`: maintenance `notes`, part `brand || ' ' || model`, standalone `notes`; every UNION column is explicitly cast. All totals (per vehicle × year × category, all-time, dashboard YTD) come from RPC `vehicle_spend_totals(p_vehicle_id uuid, p_year int DEFAULT NULL)` (SECURITY INVOKER, `GROUP BY category` over the ledger; supabase-js cannot aggregate), wrapped by `getSpendTotals()` in `db/queries.ts`; dashboard YTD and the Expenses page for the current year call the same function. UI: ledger rows with `source_type != 'standalone'` link to the source for editing; only standalone rows are edited in Expenses. A Part linked to a Maintenance Entry counts both costs additively; the form hints "enter labour on the entry, parts on the part".

### AD-10 — Unified History is a SQL view, rendered in TypeScript

- **Binds:** FR-24, FR-25; UJ-3.
- **Prevents:** loading every table to merge/filter in app code; each event type inventing its own shape; breaking Phase 2 by reshaping the view.
- **Rule:** `vehicle_history` (view, `security_invoker`, created in the final migration) is `UNION ALL` over: maintenance, rotations, tire installations (two branches: install event at `installed_on`, remove event at `removed_on`), parts (install), issues (at `noticed_on`). Fixed columns: `account_id, vehicle_id, event_type, source_id, occurred_on, odometer_km, subtype_key, title, detail, search_text, created_at`. `event_type ∈ maintenance | rotation | tire_installed | tire_removed | part_installed | issue`. Per-branch mapping: `odometer_km` = maintenance/rotation/issue `odometer_km`, installation `installed_`/`removed_odometer_km`, part `installed_odometer_km`; `occurred_on` = `performed_on` / rotation date / `installed_on` or `removed_on` / part `installed_on` / `noticed_on`; every UNION column is explicitly cast (required by `CREATE OR REPLACE VIEW`). `search_text` is lower-cased concat of notes, titles, symptoms, vendor, brand/model/part number and, for issues, a correlated sub-select `string_agg` of DTC codes (no GROUP BY across the UNION); queries use `ILIKE` with `escapeLike()` (pure). Filters (type[], date range, odometer range, text) are SQL `WHERE` combined with AND; order `occurred_on DESC, odometer_km DESC NULLS LAST, created_at DESC, event_type, source_id` (install/remove share a `source_id`); paged by `limit/offset` (50). The view stores raw facts only; one-line summaries, labels, icons and the tap-through `href` come from `history.ts` (`describeEvent`, `eventHref`). Evolution is append-only: new columns go last; Phase 2 event types are new `UNION` branches via `CREATE OR REPLACE VIEW`. Tread readings and standalone expenses are not History events.

### AD-11 — Issues and DTCs

- **Binds:** FR-21..FR-23; UJ-3.
- **Prevents:** DTC format validated differently in UI and DB; resolution links pointing at both a part and an entry.
- **Rule:** `vehicle_issues(status IN ('open','diagnosing','resolved'))`, `troubleshooting_notes TEXT` (single editable field), `resolution TEXT`, `resolved_on`, and nullable `resolved_by_maintenance_id` / `resolved_by_part_id` (`ON DELETE SET NULL`, CHECK at most one non-null; resolved fields required iff `status = 'resolved'`). `vehicle_issue_dtcs(code CHECK (code ~ '^[PBCU][0-9A-F]{4}$'), description, UNIQUE (issue_id, code))`; `normalizeDtc()` in `validation.ts` uppercases/validates with the same regex; the "resolved this issue" back-reference is a query on those FKs.

### AD-12 — Mutation protocol

- **Binds:** all actions.
- **Prevents:** divergent error shapes; client-trusted values; partial multi-row writes; stale pages.
- **Rule:** One `actions.ts` per route folder, `"use server"`, mirroring `freezer/actions.ts`. Signature `(formData | typed args) → Promise<{ success: true } | { error: string } | { needsConfirm: string; … }>`; throw only for unauthenticated. Every action: (1) `getUserAccountId()`, (2) parse + validate with `validation.ts` (no new schema library), (3) call core decisions (`evaluateOdometer`, catalog), (4) one write — or one RPC when more than one row must change together — (5) `revalidatePath` for the affected `/vehicle/...` routes. Future dates rejected via `isFuture(date, today)`. Multi-step flows that must be atomic are RPCs (`vehicle_install_tire_set`, `vehicle_replace_part`); vehicle creation inserts the vehicle then idempotently upserts default intervals (`ON CONFLICT DO NOTHING`; "Reset to default" repairs a partial seed).

### AD-13 — Selected vehicle

- **Binds:** FR-2, FR-4.
- **Prevents:** screens operating on different vehicles; trusting a cookie for authorization.
- **Rule:** Selected id is stored in cookie `rose_vehicle` (`maxAge` 1 year, `sameSite=lax`; per-device per the PRD assumption), set by a `selectVehicle` action that calls `revalidatePath('/vehicle', 'layout')`. Every page calls `getSelectedVehicle()` (a React `cache()`d helper in `db/queries.ts` that loads active vehicles and applies pure `resolveSelectedVehicle(activeVehicles, cookieId)`: valid cookie → that vehicle; otherwise the oldest active; none → empty state with "Add vehicle"). Layouts are not re-rendered on client navigation, so `layout.tsx` is chrome only and is never the source of the selection or of auth. Write forms carry an explicit hidden `vehicle_id`; actions never read the cookie. The selector renders only when more than one active vehicle exists. Archived vehicles stay readable only from History/Vehicles management.

### AD-14 — Migrations: forward-only, split by sprint, one per capability slice

- **Binds:** all tables; DoD "migration applied to dev, RLS verified".
- **Prevents:** a sprint depending on a later sprint's schema; unreviewed policy shapes; History view breaking.
- **Rule:** Files run manually in the Supabase SQL Editor, dev then prod (as with 004/005). Each file only references tables from itself or earlier files; uses `IF NOT EXISTS` where cheap; ships a commented `-- DOWN` block. Policy text is copy-identical across tables (AD-2). Every record table gets `id UUID PK DEFAULT gen_random_uuid()`, `account_id`, `vehicle_id`, `created_at`, `updated_at` (shared `vehicle_set_updated_at()` trigger), indexes on `account_id` and `(vehicle_id, <date col> DESC)`.

  | File | Sprint | Contents |
  | --- | --- | --- |
  | `006_vehicle.sql` | 1 | `vehicle_set_updated_at()`, `vehicle_bump_odometer()`, `vehicles` (make, model, year, plate, vin, `initial_odometer_km`, `current_odometer_km`, `archived_at`) + RLS + `UNIQUE(id, account_id)` |
  | `007_vehicle_maintenance.sql` | 2 | `vehicle_maintenance` + odometer trigger + RLS |
  | `008_vehicle_tires.sql` | 3 | `vehicle_tire_sets`, `vehicle_tire_installations` (+ partial unique), `vehicle_tire_readings`, `vehicle_tire_rotations`, `vehicle_install_tire_set()` |
  | `009_vehicle_intervals.sql` | 4 | `vehicle_service_intervals` (`UNIQUE(vehicle_id, service_key)`, `interval_km`, `interval_months`, `enabled`, CHECK at least one dimension) |
  | `010_vehicle_parts_expenses.sql` | 5 | `vehicle_parts`, `vehicle_replace_part()`, `vehicle_expenses`, view `vehicle_expense_ledger`, RPC `vehicle_spend_totals()` |
  | `011_vehicle_issues_history.sql` | 6 | `vehicle_issues`, `vehicle_issue_dtcs`, view `vehicle_history` |

### AD-15 — Tests: Vitest on the pure core only

- **Binds:** `src/lib/vehicle`; DoD "unit tests pass for pure logic".
- **Prevents:** test sprawl; logic that is only verifiable through the UI.
- **Rule:** Add `vitest` (^5.1.2; requires Node ≥ 22.12) as a devDependency, `"test": "vitest run"`, and `vitest.config.ts` with `environment: "node"`, `include: ["src/lib/vehicle/**/*.test.ts"]`, alias `@ → ./src`. Tests are colocated `*.test.ts`, import `describe/it/expect` explicitly (no globals; tsconfig untouched). Mandatory coverage: `service-status` (km-only, months-only, both/which-first, never done, exactly-at-due, due-soon edges, disabled, overall rollup, month-end clamp), `odometer` (ok/raises/regression), `tires` (open/closed/multiple installs, set never installed), `parts` chain, `validation` (DTC, km, cost, future date), `selection`, `history` mappers. No component, E2E or DB tests in Phase 1; RLS is verified manually per migration with a second account (query as other user returns zero rows, insert with foreign `account_id`/`vehicle_id` fails). `npm test`, `npm run lint`, `npm run build` all green is part of every story's DoD.

### AD-16 — Phase 2 stays additive

- **Binds:** Phase 2 features 10–14.
- **Prevents:** Phase 1 table rewrites when attachments, reports, inventory, or export land.
- **Rule:** Phase 1 guarantees what Phase 2 reads: every record has `id`, `account_id`, `vehicle_id`, dated column, optional `*_odometer_km`, `cost_cad` (via the ledger). Phase 2 adds only: (a) `vehicle_attachments(account_id, vehicle_id, record_type, record_id, storage_path, …)` polymorphic by `record_type` using the History `event_type` vocabulary plus `vehicle`; bucket `vehicle-files` is **private** with signed URLs and path `<account_id>/<vehicle_id>/<uuid>.<ext>`, storage policies matching `(storage.foldername(name))[1]::uuid IN (SELECT user_account_ids())` (mirrors the freezer path convention, deliberately not its public bucket); (b) reports/stats as pure functions over ledger + records (recharts already installed); (c) inventory/shopping tables referencing `vehicle_parts`; (d) CSV/PDF export reading through the same db adapters and mappers. No Phase 1 table needs an `attachments` column. Phase 2 may add an append-only odometer log for mileage trends only if per-record readings prove insufficient (revisit at Phase 2 epic 11).

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | Tables `vehicle_*` (+ `vehicles`); columns `snake_case` with unit/type suffix (`*_km`, `*_cad`, `*_on`, `*_at`); DTOs `camelCase`; files `kebab-case.ts`; catalog keys `snake_case` strings. |
| Row → DTO | Only in `src/lib/vehicle/db/mappers.ts`; coerce NUMERIC with `Number()`; pages pass DTOs, never raw rows, to components. |
| Free text | Every text column has a length CHECK (`<= 200` for names/titles/vendors, `<= 2000` for notes/symptoms/resolution); `validation.ts` enforces the same limits. |
| Ids / timestamps | UUID `gen_random_uuid()`; `created_at`/`updated_at` TIMESTAMPTZ; domain "when it happened" is always a `*_on` DATE. |
| Errors | Actions return `{ error }`/`{ needsConfirm }` per AD-12; DB constraint failures surface as a friendly message, never raw SQL text for expected cases (DTC, future date, duplicate set). |
| Auth / config | `getUserAccountId()` for writes; RLS for reads; no new env vars. `await` `cookies()`, `params`, `searchParams` (Next 16). |
| UI | Mobile-first (375 px, no horizontal scroll); forms prefill date = today (Toronto) and odometer = current; server components load, `"use client"` only for interactive forms, selector, and filters. |
| Caching | `revalidatePath` after every write; no client cache layer. |

## Stack

| Name | Version |
| --- | --- |
| Next.js (App Router) | 16.2.9 |
| React | 19.2.4 |
| TypeScript | ^5 |
| @supabase/supabase-js / @supabase/ssr | ^2.108.2 / ^0.12.0 |
| Supabase Postgres (security_invoker views need PG ≥ 15) | managed, current |
| Tailwind CSS / shadcn / lucide-react | ^4 / ^4.12.0 / ^1.22.0 |
| Vitest (new, dev only) | ^5.1.2 (npm latest 5.1.2, Node ^22.12) |
| Node.js | 22.x (use ≥ 22.12 for Vitest) |
| Hosting | Vercel Hobby + Supabase free tier (unchanged) |

## Structural Seed

```mermaid
erDiagram
  accounts ||--o{ vehicles : owns
  vehicles ||--o{ vehicle_maintenance : has
  vehicles ||--o{ vehicle_service_intervals : has
  vehicles ||--o{ vehicle_tire_sets : has
  vehicle_tire_sets ||--o{ vehicle_tire_installations : "mounted as"
  vehicle_tire_sets ||--o{ vehicle_tire_readings : measured
  vehicle_tire_sets |o--o{ vehicle_tire_rotations : rotated
  vehicles ||--o{ vehicle_tire_rotations : has
  vehicles ||--o{ vehicle_parts : has
  vehicle_parts |o--o| vehicle_parts : replaces
  vehicle_maintenance |o--o{ vehicle_parts : "installed during"
  vehicles ||--o{ vehicle_expenses : "standalone"
  vehicles ||--o{ vehicle_issues : has
  vehicle_issues ||--o{ vehicle_issue_dtcs : codes
  vehicle_issues }o--o| vehicle_maintenance : "resolved by"
  vehicle_issues }o--o| vehicle_parts : "resolved by"
```

```mermaid
graph TD
  M[vehicle_maintenance] --> L[vehicle_expense_ledger view]
  P[vehicle_parts] --> L
  E[vehicle_expenses standalone] --> L
  M --> H[vehicle_history view]
  R[vehicle_tire_rotations] --> H
  I[vehicle_tire_installations] --> H
  P --> H
  Q[vehicle_issues + dtcs] --> H
  M -. trigger: GREATEST .-> V[vehicles.current_odometer_km]
  R -. trigger .-> V
  I -. trigger .-> V
  P -. trigger .-> V
  Q -. trigger .-> V
```

```text
src/app/(rose)/vehicle/
  layout.tsx            # chrome/nav only; pages call getSelectedVehicle() (AD-13)
  page.tsx              # dashboard (FR-4)
  actions.ts            # vehicle CRUD, set odometer, selectVehicle
  vehicles/             # manage / archive
  maintenance/ [actions.ts, page.tsx, new/, [id]/]
  tires/ [actions.ts, page.tsx, [setId]/, rotations/]
  intervals/ [actions.ts, page.tsx]
  parts/ [actions.ts, page.tsx, [id]/]
  expenses/ [actions.ts, page.tsx]
  issues/ [actions.ts, page.tsx, [id]/]
  history/ page.tsx     # read-only, filters via searchParams
src/components/vehicle/ # vehicle-shell, odometer-form, status-badge, forms, types.ts (UI props only)
src/lib/vehicle/        # types, catalog, dates, odometer, service-status, tires, parts,
                        # validation, history, selection, format (+ *.test.ts)
src/lib/vehicle/db/     # queries.ts (loadDashboard, getSpendTotals, queryHistory), mappers.ts
src/lib/apps/registry.tsx   # + { id: "vehicle", name: "Vehicle", href: "/vehicle", icon, color }
supabase/migrations/006..011_vehicle_*.sql
vitest.config.ts
```

Environments: dev Supabase first, then prod, migrations applied by hand in order (record the applied file and date in the story/PR, since no migration table exists); no cron, queues, or background jobs (no reminders); no new secrets. Operations: Supabase free tier pauses on prolonged inactivity and has no user-facing export, so until Phase 2 export (feature 14) lands, take a periodic `pg_dump`/dashboard backup once real data exists (PRD flags export as possibly urgent).

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1, FR-2 vehicles, selector | `vehicles`, `layout.tsx`, `actions.ts` | AD-2, AD-13 |
| FR-3, FR-4 odometer, dashboard | `odometer.ts`, `db/queries.loadDashboard` | AD-4, AD-6, AD-9 |
| FR-5, FR-6 maintenance log | `vehicle_maintenance`, `maintenance/` | AD-4, AD-5, AD-12 |
| FR-7..FR-10 tires | `vehicle_tire_*`, `tires.ts`, RPC | AD-4, AD-7 |
| FR-11, FR-12 rotations | `vehicle_tire_rotations` | AD-4, AD-6, AD-7 |
| FR-13..FR-15 intervals, status | `catalog.ts`, `vehicle_service_intervals`, `service-status.ts` | AD-5, AD-6 |
| FR-16..FR-18 parts | `vehicle_parts`, `parts.ts`, RPC | AD-8 |
| FR-19, FR-20 expenses | `vehicle_expense_ledger`, `vehicle_expenses` | AD-9, AD-3 |
| FR-21..FR-23 issues, DTCs | `vehicle_issues`, `vehicle_issue_dtcs` | AD-11 |
| FR-24, FR-25 History | `vehicle_history`, `history.ts` | AD-10 |
| Launcher tile, `/vehicle` | `src/lib/apps/registry.tsx` (existing `ROSE_APPS`) | Design Paradigm |
| Phase 2 (10–14) | additive tables/bucket/pure reports | AD-16 |

## Assumptions

- Rotation pattern list (`front_to_back, cross, side_to_side, other`) is an architect default; PRD says "e.g.".
- Rotation baseline is vehicle-level (see AD-6); plan's per-tire position map is dropped per PRD.
- History shows one event per Issue (at `noticed_on`); the resolution is shown in the Issue detail.
- Part and issue odometers are optional; maintenance, rotation and installation odometers are required.
- Table names differ from plan §5 suggestions (`vehicle_` prefix) to avoid colliding with Money's `expenses`.

## Deferred

- Overlap/date-range exclusion constraints on tire installations (only "one open installation" is enforced); revisit if edited history produces overlaps.
- Set-aware rotation baseline and counting a seasonal swap as a rotation; revisit after the first swap in production.
- Full-text search (`tsvector`/`pg_trgm`) for History; `ILIKE` is adequate at household scale; add additively if slow.
- Multi-account membership: `getUserAccountId()` picks the first membership (existing behaviour); a household with several accounts needs an account switcher across the whole platform, not here.
- Odometer history log for mileage reports (Phase 2 epic 11) — only if per-record readings prove insufficient.
- Keyset pagination for History (offset paging suffices now).
- Per-vehicle interval profiles beyond the seeded Kia defaults; owner-manual accuracy is explicitly not required.
- Component/E2E test tooling; `bmad-qa-generate-e2e-tests` in Sprint 6 is manual/optional against this stance.
