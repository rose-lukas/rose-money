# Rose Vehicle — Data Model

Reference for maintainers. Source of truth is `supabase/migrations/006`–`011`; this note explains them. Design rationale lives in `_bmad-output/planning-artifacts/architecture-vehicle.md` (AD-1 … AD-16).

## At a glance

- **11 tables, 2 views, 3 RPCs, 3 trigger functions.** Every table is prefixed `vehicle_` (the vehicle itself is `vehicles`) because Money already owns `expenses`.
- **Units:** distance is integer km (`*_km`), money is `NUMERIC(10,2)` CAD (`*_cad`), calendar dates are `DATE` (`*_on`), moments are `TIMESTAMPTZ` (`*_at`). There is no units or currency column.
- **"Today"** is the America/Toronto calendar date, computed once in `src/lib/vehicle/db/clock.ts` and passed into the pure core.
- **Postgres ≥ 15 is required** (`ON DELETE SET NULL (column)` and `security_invoker` views).

```mermaid
erDiagram
    accounts ||--o{ vehicles : owns
    vehicles ||--o{ vehicle_maintenance : has
    vehicles ||--o{ vehicle_tire_sets : has
    vehicles ||--o{ vehicle_service_intervals : has
    vehicles ||--o{ vehicle_parts : has
    vehicles ||--o{ vehicle_expenses : has
    vehicles ||--o{ vehicle_issues : has
    vehicle_tire_sets ||--o{ vehicle_tire_installations : "on / off car"
    vehicle_tire_sets ||--o{ vehicle_tire_readings : tread
    vehicle_tire_sets |o--o{ vehicle_tire_rotations : "optional"
    vehicle_parts |o--o| vehicle_parts : "replaces_part_id"
    vehicle_maintenance |o--o{ vehicle_parts : "fitted during"
    vehicle_issues ||--o{ vehicle_issue_dtcs : codes
    vehicle_maintenance |o--o{ vehicle_issues : "resolved by"
    vehicle_parts |o--o{ vehicle_issues : "resolved by"
```

## Tables

All tables have `id UUID PK`, `account_id`, `created_at`, `updated_at`, RLS on, and (except `vehicles`) a `vehicle_id`.

| Table (migration) | Purpose and notable rules |
| --- | --- |
| `vehicles` (006) | make, model, year (1900–2100), plate (≤20), vin (≤17), `initial_odometer_km`, `current_odometer_km`, `archived_at`. `UNIQUE (id, account_id)` is the target of every child's composite FK. |
| `vehicle_maintenance` (007) | `service_type` (CHECK: `oil_change, brakes, fluids, repair, inspection, other`), `service_key` (free text 1–100, validated in the app against `catalog.ts`; **one row per service per visit**), `performed_on`, `odometer_km` (required), `cost_cad` (NULL or 0 = no cost; for a multi-service visit the total sits on the first row only), `vendor`, `is_diy`, `notes`. CHECK: a DIY entry has no vendor. |
| `vehicle_tire_sets` (008) | `season` (`summer, winter, all_season`), brand, model, size (free text), `purchased_on`, `archived_at`. No cost column. |
| `vehicle_tire_installations` (008) | One stretch of a set on the car: `installed_on/_odometer_km`, `removed_on/_odometer_km`. Open while `removed_on IS NULL`. Partial unique index `uq_vehicle_tire_installations_one_open` allows **one open installation per vehicle**. CHECKs: removal date and km are both set or both null; removal ≥ install. |
| `vehicle_tire_readings` (008) | Tread depth `depth_mm NUMERIC(3,1)`, 0–30, per set. |
| `vehicle_tire_rotations` (008) | `rotated_on`, `odometer_km`, `pattern` (`front_to_back, cross, side_to_side, other`), optional `tire_set_id` (`ON DELETE SET NULL (tire_set_id)`), location, notes. |
| `vehicle_service_intervals` (009) | `UNIQUE (vehicle_id, service_key)`, `interval_km`, `interval_months`, `enabled`. CHECK: at least one dimension. **Seeded by the app**, not the migration. |
| `vehicle_parts` (010) | category (free text, validated against `parts.ts`), brand, model, part_number, `installed_on`, optional odometers, `status` (`installed, replaced`), `replaced_on/_odometer_km`, `replaces_part_id` (composite self-FK, `UNIQUE`, so each part is replaced at most once), `maintenance_entry_id`, `cost_cad`, vendor, notes. |
| `vehicle_expenses` (010) | **Standalone** expenses only: `category` (`maintenance, parts, repair, tools, other`), `amount_cad > 0`, `spent_on`, vendor, notes. |
| `vehicle_issues` (011) | title, symptoms, `noticed_on`, optional `odometer_km`, `status` (`open, diagnosing, resolved`), `troubleshooting_notes`, `resolution`, `resolved_on`, `resolved_by_maintenance_id` / `resolved_by_part_id` (at most one). CHECKs: resolved ⇔ resolution text and date present; `resolved_on ≥ noticed_on`. |
| `vehicle_issue_dtcs` (011) | `code ~ '^[PBCU][0-9A-F]{4}$'`, description, `UNIQUE (issue_id, code)`. Cascades with its issue. |

Free-text columns carry length CHECKs (≤200 for names, vendors, titles; ≤2000 for notes, symptoms, resolution) that mirror `src/lib/vehicle/validation.ts`.

### Keys and deletes

- Every child has `FOREIGN KEY (vehicle_id, account_id) REFERENCES vehicles (id, account_id) ON DELETE CASCADE`, so a row can never point at another account's vehicle.
- Parents that are referenced by grandchildren also declare `UNIQUE (id, vehicle_id)` (maintenance, tire sets, parts, issues). Grandchildren reference them with a composite FK that includes `vehicle_id`.
- Optional links use the column-list form `ON DELETE SET NULL (<fk_col>)`, so deleting the target never nulls `vehicle_id`. Deleting a maintenance entry therefore leaves parts and issues in place and clears just the link.
- Owned children (installations, readings, DTCs) use `ON DELETE CASCADE`.

## Views

### `vehicle_expense_ledger` (010)

`security_invoker = true`. The only expense read model: `UNION ALL` of three sources, each only where cost > 0.

| `source_type` | Source | `category` | `spent_on` |
| --- | --- | --- | --- |
| `maintenance` | `vehicle_maintenance` | `repair` if `service_type = 'repair'`, else `maintenance` | `performed_on` |
| `part` | `vehicle_parts` | `parts` | `installed_on` |
| `standalone` | `vehicle_expenses` | its own category | `spent_on` |

Columns: `account_id, vehicle_id, source_type, source_id, category, amount_cad, spent_on, vendor, description`.

### `vehicle_history` (011)

`security_invoker = true`. Raw facts for the History timeline; labels, summaries, links and grouping are built in `src/lib/vehicle/history.ts`.

Columns: `account_id, vehicle_id, event_type, source_id, occurred_on, odometer_km, subtype_key, title, detail, search_text, created_at`.

| `event_type` | From | `occurred_on` | `source_id` |
| --- | --- | --- | --- |
| `maintenance` | `vehicle_maintenance` | `performed_on` | entry id |
| `rotation` | `vehicle_tire_rotations` | `rotated_on` | rotation id |
| `tire_installed` | installations ⨝ sets | `installed_on` | **tire set id** |
| `tire_removed` | installations ⨝ sets, where removed | `removed_on` | **tire set id** |
| `part_installed` | `vehicle_parts` | `installed_on` | part id |
| `issue` | `vehicle_issues` | `noticed_on` | issue id |

Tire events use the set id because the page they open is `/vehicle/tires/<set id>` (a deliberate deviation from AD-10's wording). Not in History: tread readings, standalone expenses, the "replaced" side of a part, an issue's resolution (it's one event at `noticed_on`). `search_text` is lower-cased, space-joined text from the row (underscore keys turned into spaces; for issues, also notes, resolution and DTC codes plus descriptions); the app matches it with `ILIKE` after `escapeLike()`.

Because `CREATE OR REPLACE VIEW` can only **append** columns, extend the view by adding columns at the end or new `UNION ALL` branches.

## Functions (RPCs)

All are `SECURITY INVOKER`, `SET search_path = public`, with `EXECUTE` revoked from `PUBLIC` and `anon` and granted to `authenticated`. They derive `account_id` / `vehicle_id` from the row they read, never from parameters.

| Function | Does | Named exceptions (message is the code) |
| --- | --- | --- |
| `vehicle_install_tire_set(p_tire_set_id, p_on, p_odometer_km, p_remove_current)` → UUID | Atomically install a set, closing the open installation at the same date and odometer when `p_remove_current`. Locks the vehicle row first. | `TIRE_SET_NOT_FOUND`, `TIRE_SET_ARCHIVED`, `TIRE_ALREADY_ON`, `TIRE_OTHER_ON`, `TIRE_ODO_LOWER`, `TIRE_DATE_EARLIER` |
| `vehicle_replace_part(p_old_id, p_category, …, p_maintenance_entry_id)` → UUID | Locks the old part, inserts the new one with `replaces_part_id`, marks the old one replaced with the new install date and odometer. | `PART_NOT_FOUND`, `PART_ALREADY_REPLACED`, `PART_DATE_EARLIER`, `PART_ODO_LOWER`, `PART_ENTRY_NOT_FOUND` |
| `vehicle_spend_totals(p_vehicle_id, p_year DEFAULT NULL)` → table | Per-category totals from the ledger plus `grand_total_cad` (same on every row). `p_year` NULL = all time. The only place money is summed. | none |

The app maps the named exceptions to friendly text (`tireRpcErrorMessage()` in `tires.ts`, `partRpcErrorMessage()` in `parts.ts`).

## Triggers

| Trigger function | Used by | Behaviour |
| --- | --- | --- |
| `vehicle_set_updated_at()` | every table, `BEFORE UPDATE` (`trg_<table>_updated_at`) | sets `updated_at = now()` |
| `vehicle_bump_odometer()` | see below | `current_odometer_km = GREATEST(current_odometer_km, reading)`; NULL readings are ignored; `SECURITY INVOKER`, so the update runs under the caller's RLS |
| `vehicle_parts_sync_predecessor()` | `vehicle_parts`, `AFTER UPDATE OF installed_on, installed_odometer_km` when `replaces_part_id` is set | copies the new install date and odometer onto the replaced part's `replaced_on` / `replaced_odometer_km` |

## The odometer rule

1. **Every record carries its own reading.** Maintenance, rotations, tire installs/removes: required. Parts and issues: optional.
2. **The vehicle's current odometer is the highest accepted reading.** `vehicle_bump_odometer()` raises it; it never lowers it. Deleting a record never changes it.
3. **Two triggers per reading column.** Postgres forbids `OLD` in the `WHEN` clause of an `INSERT` trigger, so each reading column gets:
   - `trg_<table>_<col>_ins` — `AFTER INSERT … EXECUTE FUNCTION vehicle_bump_odometer('<col>')`
   - `trg_<table>_<col>_upd` — `AFTER UPDATE OF <col> … WHEN (NEW.<col> IS DISTINCT FROM OLD.<col>)`
   The column name goes in `TG_ARGV[0]`, so editing notes or cost never re-raises the odometer.
4. **Reading columns wired up (7 columns, 14 triggers):** `vehicle_maintenance.odometer_km`, `vehicle_tire_installations.installed_odometer_km` and `.removed_odometer_km`, `vehicle_tire_rotations.odometer_km`, `vehicle_parts.installed_odometer_km` and `.replaced_odometer_km`, `vehicle_issues.odometer_km`.
5. **Regression confirmation is not in the database.** A reading below the current odometer is accepted by Postgres. Maintenance, rotation, part (create/update) and issue (create/update) actions call `evaluateEntryOdometer(currentKm, proposedKm, performedOn, today)` (`src/lib/vehicle/odometer.ts`, `today` = Toronto). It returns `ok | raises | regression | backdated`:
   - `backdated` = lower **and** the entry date is before today. Saved with no prompt; the trigger leaves the vehicle odometer alone. This is how past history is logged.
   - `regression` = lower and the entry date is today or later (it claims to be current). The action returns `needsConfirm: "odometer_regression"` first; after confirmation it saves and the trigger still leaves the odometer alone.
   - Update actions only evaluate when the reading itself changed. The forms use the same function for the hint (neutral for `backdated`, amber for `regression`).
   - The tire install/remove and part replace flows keep the strict `evaluateOdometer()` (their RPCs also enforce `TIRE_ODO_LOWER` / `PART_ODO_LOWER`).
6. **The one way down:** the dashboard's `setOdometer` action writes `vehicles.current_odometer_km` directly, after a confirm, guarded by `expected_km` so a stale screen cannot overwrite a newer value.

## The ledger rule

A cost is stored **once, on its source row** (`vehicle_maintenance.cost_cad`, `vehicle_parts.cost_cad`, or a standalone `vehicle_expenses` row). The app never writes expense copies. `vehicle_expense_ledger` reads the three sources and `vehicle_spend_totals()` aggregates them, so editing or deleting a source changes the totals automatically and nothing is double-counted. The dashboard's year-to-date card and the Expenses page call the same function. Never sum money in TypeScript.

**Several services in one visit:** `vehicle_maintenance` stays **one row per `service_key`** (intervals, "last done", History and the ledger all key on it). Logging N services at once inserts N rows in a single `INSERT` (atomic) that share `performed_on`, `odometer_km`, vendor/`is_diy` and notes; each row's `service_type` is derived from its own key via the catalog. The visit's single total cost is stored on the **first** selected row only; the other rows have `cost_cad = NULL`, so the ledger (cost > 0) counts it exactly once. The odometer / back-date check (`evaluateEntryOdometer`) runs once per save. Editing is per row (one service). Logic: `src/lib/vehicle/multi-service.ts` (`validateNewMaintenanceEntries`, max 8 services per visit). No schema change.

## Tenancy and RLS

- Every table has `account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE`, RLS enabled and one policy, copy-identical to `004_freezer.sql`:
  ```sql
  CREATE POLICY "Users access own account <table>"
      ON <table> FOR ALL
      USING (account_id IN (SELECT user_account_ids()))
      WITH CHECK (account_id IN (SELECT user_account_ids()));
  ```
- Views use `security_invoker = true`; functions are `SECURITY INVOKER`. The caller's RLS applies throughout. There is no `SECURITY DEFINER` code.
- Server actions set `account_id` from `getUserAccountId()` (first membership) and also filter by it. The `rose_vehicle` cookie only remembers which vehicle is selected. It is never authorization.
- **Checking RLS for a new object:** sign in as a user from a different account; `select` returns zero rows, and an `insert` with the other account's `account_id` or `vehicle_id` fails.

## Migrations 006–011

Run by hand in the Supabase SQL Editor, dev first, then prod. There is no migration runner and no tracking table, so apply them in this order and record that you did. Each file is re-runnable (`IF NOT EXISTS`, `DROP … IF EXISTS`, `CREATE OR REPLACE`) and ends with a commented `DOWN` block.

| # | File | Adds | Needs |
| --- | --- | --- | --- |
| 006 | `006_vehicle.sql` | `vehicle_set_updated_at()`, `vehicle_bump_odometer()`, `vehicles` | `accounts`, `user_account_ids()` (003) |
| 007 | `007_vehicle_maintenance.sql` | `vehicle_maintenance` + odometer triggers | 006 |
| 008 | `008_vehicle_tires.sql` | tire sets, installations, readings, rotations, `vehicle_install_tire_set()` + odometer triggers | 006 |
| 009 | `009_vehicle_intervals.sql` | `vehicle_service_intervals` | 006 |
| 010 | `010_vehicle_parts_expenses.sql` | `vehicle_parts`, predecessor-sync trigger, `vehicle_replace_part()`, `vehicle_expenses`, `vehicle_expense_ledger`, `vehicle_spend_totals()` | 006, 007 |
| 011 | `011_vehicle_issues_history.sql` | `vehicle_issues`, `vehicle_issue_dtcs`, `vehicle_history` | 006, 007, 008, 010 |

The dashboard degrades gracefully if 010 or 011 is missing (only the spend and issues cards fail), but History and Expenses need them.

## Adding a migration

1. Create `supabase/migrations/012_vehicle_<slug>.sql` (next number; one file per capability slice). Header: purpose, "Run this in the Supabase SQL Editor (dev first, then prod)", `Requires:` list.
2. Reference only tables from earlier files.
3. For a new table: `id UUID PK DEFAULT gen_random_uuid()`, `account_id`, `vehicle_id`, `created_at`, `updated_at`; composite FK `(vehicle_id, account_id)`; `ENABLE ROW LEVEL SECURITY`; the copy-identical policy; `trg_<table>_updated_at`; indexes on `account_id` and `(vehicle_id, <date col> DESC)`; length CHECKs for free text.
4. If other tables will reference it, add `UNIQUE (id, vehicle_id)`. For nullable links use `ON DELETE SET NULL (<col>)`.
5. If it stores an odometer reading, add the **two** bump triggers (see above).
6. Views: `WITH (security_invoker = true)`, cast every `UNION` column, only append columns. Functions: `SECURITY INVOKER`, `SET search_path = public`, `REVOKE … FROM PUBLIC, anon; GRANT … TO authenticated`.
7. Keep keyed lists (service keys, part categories) in TypeScript, not CHECKs, so they can grow without a migration.
8. Add a commented `DOWN` block. Test in dev, verify RLS with a second account, then apply to prod.
9. Update the app side: `types.ts`, `db/mappers.ts`, `db/queries.ts`, validation and tests. Then update this document.

## Known limitations

- **No backup or export until Phase 2.** Data lives only in Supabase. Take your own dump or table exports.
- **No un-archive for vehicles**, and an archived vehicle's records are not viewable in the app (the Archived list shows only name, plate, odometer, date). Archived tire sets are the same: no restore.
- **No part delete.** Parts can be edited and replaced, not removed. Tire sets, tread readings and rotations have no delete either, and rotations have no edit.
- **History shows no cost.** `vehicle_history` carries no money column; costs are in the ledger / Expenses.
- **Issue + DTC save is not atomic.** An issue and its codes are separate writes. `createIssue` removes the new issue again if the codes fail; `updateIssue` writes the issue first and then syncs codes, so a code failure reports an error after the issue fields have already been saved.
- **Tire sets have no cost column.** Tire purchases must be entered as a standalone expense.
- **Only "one open installation per vehicle" is enforced.** Date-overlap of past installations is not (edited history could overlap).
- **Rotation baseline is per vehicle**, not per set.
- **Multi-account households:** `getUserAccountId()` picks the first membership, as everywhere in Rose.
- **History search is `ILIKE`** over `search_text` with offset paging; fine at household scale, revisit if slow.
- **Odometer rule has no history log.** Only the current value and per-record readings exist.
