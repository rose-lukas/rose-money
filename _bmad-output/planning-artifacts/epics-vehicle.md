---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - _bmad-output/planning-artifacts/prds/prd-finance-2026-12-04/prd.md
  - _bmad-output/planning-artifacts/prds/prd-finance-2026-12-04/addendum.md
  - _bmad-output/planning-artifacts/architecture-vehicle.md
  - _bmad-output/planning-artifacts/ux-vehicle.md
  - _bmad-output/planning-artifacts/vehicle-app-plan.md
---

# Rose Vehicle - Epic Breakdown

## Overview

Epic and story breakdown for Rose Vehicle Phase 1 (PRD FR-1..FR-25), decomposed from the PRD, the architecture spine (AD-1..AD-16) and the UX spec. One epic per plan sprint; each epic ships a usable slice. Stories are sized for one dev session and depend only on earlier stories. Tables are created by the story that first needs them (migration files `006`..`011` per AD-14 are built up story by story and applied to dev Supabase as each story lands). Phase 2 (attachments, mileage reports, statistics, inventory, export) is out of scope.

**Resolved conflict:** UX §8 says the selected vehicle persists in localStorage; architecture AD-13 says cookie `rose_vehicle`. **Architecture wins** (server components need it).

## Requirements Inventory

### Functional Requirements

FR-1: Manage Vehicles (add, edit, archive; account-scoped)
FR-2: Vehicle selector (hidden with one vehicle; selection remembered)
FR-3: Update Odometer from dashboard (regression confirm; records raise it)
FR-4: Dashboard summary (overview, odometer, last per Service Type, overall status, active Tire Set + Accumulated km, open Issues, YTD spend)
FR-5: Create/edit/delete Maintenance Entry (updates odometer; cost counts as Expense)
FR-6: List Maintenance Entries (newest first, filter by Service Type)
FR-7: Manage Tire Sets
FR-8: Install and remove a Tire Set (one installed at a time; swap)
FR-9: Accumulated km per Tire Set
FR-10: Tread Readings
FR-11: Record a Tire Rotation
FR-12: Rotation list and km since last rotation
FR-13: Default Service Intervals seeded per Vehicle
FR-14: Edit Service Intervals (edit, add, disable, reset)
FR-15: Compute Maintenance Status (whichever comes first)
FR-16: Manage Parts
FR-17: Replace a Part (replacement chain)
FR-18: List Parts with filters
FR-19: Record and roll up Expenses (no double entry)
FR-20: Spending totals per Vehicle by year/all-time/category
FR-21: Manage Issues
FR-22: DTCs on an Issue
FR-23: Link Issue resolution to Maintenance Entry or Part
FR-24: Unified History timeline
FR-25: Search and filter History

### NonFunctional Requirements

NFR1: Mobile-first; every screen usable at 375 px (and 320 px / 200% zoom) with no horizontal scroll.
NFR2: Logging a standard Maintenance Entry takes under 60 s / about 4 touches (SM-2).
NFR3: Data visible only to household account members (RLS on every table, view, RPC).
NFR4: CAD currency and km only; calendar dates as `YYYY-MM-DD` in America/Toronto.
NFR5: No reminders or notifications of any kind.
NFR6: Accessibility WCAG 2.2 AA floor (44 px targets, contrast, icon + text for status, labelled forms, live regions).
NFR7: Every story DoD: `npm run lint`, `npm test`, `npm run build` pass; migration applied to dev with RLS verified using a second account.

### Additional Requirements

- AR1: Pure domain core in `src/lib/vehicle/` (no supabase/next/react/`new Date()`); ESLint override enforces it (AD-1).
- AR2: Vitest (^5.1.2, Node ≥ 22.12) for `src/lib/vehicle/**/*.test.ts` only (AD-15).
- AR3: Every table `vehicle_*` with `account_id` + freezer-style RLS, composite FKs, `updated_at` trigger (AD-2, AD-14).
- AR4: Odometer per record; `vehicles.current_odometer_km` raised by trigger `vehicle_bump_odometer()`; only dashboard action can lower it (AD-4).
- AR5: Single catalog `catalog.ts` (service keys, defaults, thresholds) (AD-5).
- AR6: Atomic RPCs `vehicle_install_tire_set`, `vehicle_replace_part`; views `vehicle_expense_ledger`, `vehicle_history`; RPC `vehicle_spend_totals` (AD-7..AD-10).
- AR7: Mutation protocol: one `actions.ts` per route, return `{success}|{error}|{needsConfirm}`, `revalidatePath` (AD-12).
- AR8: Selected vehicle in cookie `rose_vehicle`, via `getSelectedVehicle()` (AD-13).
- AR9: Phase 2 additive: do not add attachment columns; no placeholders in UI (AD-16).

### UX Design Requirements

- UX-DR1: `VehicleShell` cloned from `MoneyShell`; bottom nav Home · Tires · ＋Log · History · More; desktop sidebar; More sheet lists Log, Parts, Expenses, Issues, Intervals, Vehicles.
- UX-DR2: Launcher tile `vehicle`, amber→orange, route `/vehicle`.
- UX-DR3: Status language OK / Due soon / Overdue / No record, each icon + text + colour with dark variants; lists sort worst first with plain-words reason.
- UX-DR4: Dashboard order: odometer, status banner + list, tires, issues, spend, recent activity; no placeholders for unbuilt sections.
- UX-DR5: Fast log flow: service chip → odometer → cost → save; odometer regression dialog defaults to "Fix value".
- UX-DR6: Tire swap as one sheet with swap summary and single "Swap tires" button.
- UX-DR7: DTC chip input (uppercase, validation message, removable chips, optional description).
- UX-DR8: History timeline grouped by month, search + filter sheet, removable filter chips, match highlighting.
- UX-DR9: Empty, loading and error states for every screen; zero-vehicle full-screen "Add your first vehicle".
- UX-DR10: Sheet (mobile) / Dialog (≥sm) and confirm `alertdialog` primitives under `components/ui/`; Freezer `Modal` not reused.

### FR Coverage Map

FR-1: Epic 1 · FR-2: Epic 1 · FR-3: Epic 1 · FR-4: Epics 1 (overview/odometer), 2 (last per type), 3 (tire card), 4 (status), 5 (spend), 6 (issues)
FR-5: Epic 2 · FR-6: Epic 2
FR-7..FR-12: Epic 3
FR-13..FR-15: Epic 4
FR-16..FR-20: Epic 5
FR-21..FR-25: Epic 6

## Epic List

### Epic 1: Vehicles, Odometer & Dashboard Shell
Owner can open Vehicle from Rose, add the Carnival, keep its odometer current and see an overview. **FRs:** FR-1, FR-2, FR-3, FR-4 (part). **Sprint 1.**

### Epic 2: Maintenance Log
Owner can log, edit, delete and browse every service done, and see last done per type on the dashboard. **FRs:** FR-5, FR-6, FR-4 (part). **Sprint 2.**

### Epic 3: Tires & Rotation
Owner can track summer/winter sets, swap them, see accumulated km and tread, and log rotations. **FRs:** FR-7..FR-12, FR-4 (part). **Sprint 3.**

### Epic 4: Service Intervals & Maintenance Status
Owner sees at a glance what is OK, due soon or overdue, using editable intervals. No reminders. **FRs:** FR-13..FR-15, FR-4 (part). **Sprint 4.**

### Epic 5: Parts & Expenses
Owner can track installed parts and their replacement history, and see total running cost in CAD. **FRs:** FR-16..FR-20, FR-4 (part). **Sprint 5.**

### Epic 6: Issues, History & Release Hardening
Owner can document problems with DTCs, search the complete history, and Phase 1 is QA'd and documented. **FRs:** FR-21..FR-25, FR-4 (part). **Sprint 6.**

---

## Epic 1: Vehicles, Odometer & Dashboard Shell

Owner can open Vehicle from Rose, add vehicles, keep the odometer current and see an overview.

### Story 1.1: Vehicle app shell, launcher tile and test tooling

As the owner,
I want a Vehicle tile on the Rose launcher that opens a mobile-friendly Vehicle area,
So that the app has a home and later features can be added.

**Acceptance Criteria:**

**Given** I am logged in **When** I open the Rose launcher **Then** a "Vehicle" tile (amber→orange, "Maintenance, tires & costs") appears and opens `/vehicle` (UX-DR2).
**And** `/vehicle` renders `VehicleShell` with bottom nav (Home · Tires · ＋Log · History · More) at <640 px and a sidebar at ≥640 px, matching Money's shell (UX-DR1).
**And** nav items for features not yet built are not rendered (no "coming soon").
**Given** Vitest is installed **When** I run `npm test` **Then** it runs `src/lib/vehicle/**/*.test.ts` with a passing sample test (AR2).
**And** the ESLint override from AD-1 fails lint when a file in `src/lib/vehicle/` (outside `db/`) imports `@/lib/supabase/*`, `next/*` or `react`, or calls `new Date()`/`Date.now()` (AR1).
**And** `npm run lint`, `npm test`, `npm run build` pass.

### Story 1.2: Add a vehicle

As the owner,
I want to add my Kia Carnival with make, model, year and starting odometer,
So that everything else has a vehicle to attach to.

**Acceptance Criteria:**

**Given** migration `006_vehicle.sql` is applied (`vehicle_set_updated_at()`, `vehicle_bump_odometer()`, `vehicles` with RLS and `UNIQUE(id, account_id)`) **When** a second household account queries `vehicles` **Then** it sees zero rows of mine.
**Given** no vehicles exist **When** I open `/vehicle` **Then** I see the full-screen "Add your first vehicle" state (UX-DR9, FR-1).
**When** I submit make, model, year and starting odometer (plate and VIN optional) **Then** the vehicle is created for my account, `current_odometer_km` = starting odometer, and I land on the dashboard.
**And** missing make/model/year/odometer is rejected with inline errors; negative km is rejected.
**And** `getSelectedVehicle()` and pure `resolveSelectedVehicle()` exist with unit tests (valid cookie, stale cookie, none) (AD-13).

### Story 1.3: Edit, archive and select vehicles

As the owner,
I want to edit or archive vehicles and switch between them when I have more than one,
So that the app works for multiple cars without clutter for one.

**Acceptance Criteria:**

**Given** a vehicle exists **When** I open More → Vehicles **Then** I can edit its details or archive it (FR-1).
**Given** exactly one active vehicle **Then** no selector is shown and its name is plain text on the dashboard (FR-2, UX §8).
**Given** two or more active vehicles **Then** a vehicle chip (≥44 px) opens a sheet listbox; choosing one sets cookie `rose_vehicle` (1 year) and keeps me on the same section (AD-13).
**And** archived vehicles disappear from the selector and dashboard, remain readable under Vehicles, and their data is kept.
**And** write forms carry hidden `vehicle_id`; actions never read the cookie.

### Story 1.4: Update the odometer

As the owner,
I want to update the current odometer from the dashboard,
So that every new record starts from the right number.

**Acceptance Criteria:**

**Given** the dashboard **When** I tap the odometer and enter a higher value **Then** `current_odometer_km` updates and the dashboard shows it formatted in km (FR-3, NFR4).
**When** I enter a lower value **Then** an `alertdialog` asks to confirm with "Fix value" default; confirming sets it as the new current; cancelling changes nothing (AD-4, UX-DR5).
**And** the write is guarded by `WHERE current_odometer_km = $expected`; zero rows re-prompts with the fresh value.
**And** pure `evaluateOdometer(current, proposed)` returns `ok | raises | regression` with unit tests.
**And** the trigger `vehicle_bump_odometer()` is verified by inserting a test record with a higher reading (manual check noted in PR).

### Story 1.5: Dashboard overview

As the owner,
I want a dashboard showing my vehicle and odometer at a glance,
So that I have a useful home screen from day one.

**Acceptance Criteria:**

**Given** a vehicle **When** I open `/vehicle` **Then** I see make/model/year/plate/VIN overview and current Odometer in km (FR-4, UX-DR4).
**And** sections for features not yet built are not shown; later epics add their sections.
**And** loading skeleton and error states exist (UX-DR9).
**And** the page has no horizontal scroll at 375 px and 320 px (NFR1); visual review against UX spec done by John/Sally.

---

## Epic 2: Maintenance Log

Owner can log, edit, delete and browse every service done, and see last done per type.

### Story 2.1: Log a maintenance entry (fast path)

As the owner,
I want to log an oil change or other work in under a minute,
So that my records are complete without effort.

**Acceptance Criteria:**

**Given** migration `007_vehicle_maintenance.sql` (`vehicle_maintenance`, odometer trigger, RLS, composite FK) and `catalog.ts` with service keys, types and defaults (AR5) **When** I tap ＋Log **Then** I see service chips grouped by type (UX-DR5).
**When** I pick "Oil & filter", edit odometer (prefilled with current), optionally enter cost (CAD) and vendor or DIY and notes, and save **Then** an entry is stored with `service_type` derived from `service_key` by the catalog, date defaults to today (Toronto) (FR-5).
**And** the vehicle's current odometer rises if the reading is higher (trigger).
**And** future dates are rejected (`isFuture`); negative cost rejected; text limits enforced.
**And** the common case takes ≤4 touches; success toast; entry visible in the list.
**And** unit tests cover catalog derivation and validation.

### Story 2.2: Edit and delete maintenance entries; odometer regression guard

As the owner,
I want to fix or remove an entry and be warned about odometer typos,
So that a typo doesn't corrupt my history.

**Acceptance Criteria:**

**Given** an entry **When** I edit any field and save **Then** changes persist and the vehicle odometer is not re-raised unless the reading column changed (FR-5, AD-4).
**When** I delete an entry (confirm dialog) **Then** it is removed and the vehicle odometer does not decrease.
**When** a reading is lower than current **Then** a dialog (default "Fix value") appears; confirming stores the lower reading as entered and leaves current unchanged (UJ-1 edge case).
**And** RPC/actions call `evaluateOdometer` before writing.

### Story 2.3: Maintenance list and filter

As the owner,
I want to browse entries newest first and filter by type,
So that I can find past work quickly.

**Acceptance Criteria:**

**Given** entries exist **When** I open the Log list **Then** rows show type/subtype, date, odometer and cost, newest first (FR-6).
**When** I filter by Service Type **Then** only matching entries show; clearing restores all.
**And** empty state with "Log your first service" (UX-DR9); tapping a row opens edit.

### Story 2.4: Dashboard — last maintenance per service type

As the owner,
I want the dashboard to show when each kind of service was last done,
So that I know the car's service state without searching.

**Acceptance Criteria:**

**Given** entries **When** I open the dashboard **Then** a "Last done" list shows date and km per Service Type, from `lastPerServiceType()` (pure, tested) (FR-4).
**And** types never logged show "No record".
**And** ordering ties resolve by date, then odometer, then created_at.
**And** after UJ-1 (log oil change at 61,350) the dashboard shows odometer 61,350 and Oil & filter last done today.

---

## Epic 3: Tires & Rotation

Owner can track tire sets, swap them, see accumulated km and tread, and log rotations.

### Story 3.1: Manage tire sets

As the owner,
I want to add my summer and winter tire sets,
So that I know what tires I own.

**Acceptance Criteria:**

**Given** migration `008_vehicle_tires.sql` creates `vehicle_tire_sets` (RLS, composite FK, `archived_at`) **When** I add a set with season (summer/winter/all-season), brand, model, size (free text) and purchase date **Then** it appears on the Tires screen (FR-7).
**And** I can edit and archive a set; archived sets are hidden but history survives; sets are never hard-deleted by the app.
**And** a set belongs to one vehicle; empty state per UX-DR9; Tires nav item appears.

### Story 3.2: Install, remove and swap tire sets

As the owner,
I want to swap winter and summer tires in one step,
So that the record of what's on the car stays correct.

**Acceptance Criteria:**

**Given** `vehicle_tire_installations` with partial unique index `(vehicle_id) WHERE removed_on IS NULL` and RPC `vehicle_install_tire_set(...)` **When** I install set B while set A is installed **Then** the sheet shows the swap summary (A out, B in, same date/km) and one "Swap tires" action closes A and opens B atomically (FR-8, UX-DR6, UJ-2).
**And** at most one set is installed at a time (DB-enforced); RPC errors (`TIRE_ODO_LOWER`, `TIRE_SET_ARCHIVED`, `TIRE_ALREADY_ON`, `TIRE_OTHER_ON`) map to friendly messages.
**And** remove-only closes the open installation with date and odometer.
**And** installation odometers go through `evaluateOdometer`; the vehicle odometer rises via trigger.
**And** installations are retained for history.

### Story 3.3: Accumulated km and tire cards

As the owner,
I want to see how far each set has gone,
So that I know when it's time to replace them.

**Acceptance Criteria:**

**Given** installations **Then** `accumulatedKm(installations, currentKm)` = Σ max(0, (removed ?? current) − installed), pure and unit-tested for open, closed, multiple installs and never-installed sets (FR-9).
**And** each Tire Set card shows season, size, status (On vehicle / In storage) and Accumulated km.
**And** the dashboard gets a Tires card with the active set and its Accumulated km (FR-4, UX-DR4).

### Story 3.4: Tread readings

As the owner,
I want to record tread depth over time,
So that I can see wear.

**Acceptance Criteria:**

**Given** `vehicle_tire_readings` **When** I add a reading (mm to 0.1, date) to a set **Then** it appears newest first with change from the previous reading via `treadDeltas()` (pure, tested) (FR-10).
**And** depth below 3.0 mm shows an informational note only (no alert).
**And** invalid depth (negative, >30) is rejected.

### Story 3.5: Record a tire rotation

As the owner,
I want to log each rotation with where and how it was done,
So that I know when I last rotated.

**Acceptance Criteria:**

**Given** `vehicle_tire_rotations` **When** I record date, odometer, pattern (front-to-back, cross, side-to-side, other), location (free text) and notes **Then** the rotation is saved against the active set by default (`tire_set_id` stored) (FR-11).
**And** the vehicle odometer rises via trigger; lower reading follows the confirm flow.
**And** no per-tire position map exists.

### Story 3.6: Rotation list and km since last rotation

As the owner,
I want to see my rotations and the km since the last one,
So that I can judge when the next is due.

**Acceptance Criteria:**

**Given** rotations **Then** the Tires screen lists them newest first (FR-12).
**And** `kmSinceLastRotation` (pure, tested, shared baseline = latest rotation for the vehicle, any set) shows on Tires and the dashboard Tires card.
**And** with none recorded, "No record" is shown.

---

## Epic 4: Service Intervals & Maintenance Status

Owner sees what is OK, due soon or overdue. Status only; no reminders.

### Story 4.1: Seed default service intervals

As the owner,
I want sensible default intervals for my vehicle,
So that status works without setup.

**Acceptance Criteria:**

**Given** migration `009_vehicle_intervals.sql` (`vehicle_service_intervals`, `UNIQUE(vehicle_id, service_key)`, CHECK at least one dimension) **When** a vehicle is created **Then** the 12 defaults from `DEFAULT_SERVICE_INTERVALS` (addendum values) are upserted `ON CONFLICT DO NOTHING` (FR-13).
**And** existing vehicles (e.g. the Carnival) get seeded when the dashboard/intervals page finds missing default rows.
**And** the constant in TS is the only source of defaults; the migration seeds nothing.

### Story 4.2: Compute and show maintenance status

As the owner,
I want the dashboard to say what's OK, due soon or overdue,
So that I never have to guess.

**Acceptance Criteria:**

**Given** `computeServiceStatus`, `overallStatus`, `pickLastDone`, `addMonths` (pure, end-of-month clamp) **Then** unit tests cover km-only, months-only, both/whichever first, never done, exactly-at-due, due-soon edges (10% km / 30 days), disabled, overall rollup (FR-15, AR5).
**And** `tire_rotation` uses rotations; other keys use maintenance by `service_key` plus catalog `credits`.
**And** the dashboard shows an overall banner ("All good" / "1 due soon" / "2 overdue · 1 due soon" / "No service history yet") and a worst-first list with plain-words reasons ("Due in 650 km") (UX-DR3, FR-4).
**And** No record never makes overall Overdue.
**And** every status has icon + text + colour in light/dark.

### Story 4.3: Edit service intervals

As the owner,
I want to adjust intervals for my vehicle,
So that status reflects how I actually maintain it.

**Acceptance Criteria:**

**Given** `/vehicle/intervals` **When** I edit km and/or months, disable, add an interval for a catalog key, or reset to default **Then** changes persist per vehicle and status updates (FR-14).
**And** an interval may be km only, months only or both; neither is rejected.
**And** copy states intervals only drive status; no reminder/notification wording or controls anywhere (NFR5).
**And** Intervals is reachable via More and a dashboard "Edit intervals" link.

---

## Epic 5: Parts & Expenses

Owner can track parts and replacement history, and see running cost in CAD.

### Story 5.1: Add and edit parts

As the owner,
I want to record parts I install,
So that I know what is on the vehicle.

**Acceptance Criteria:**

**Given** migration `010_vehicle_parts_expenses.sql` creates `vehicle_parts` (self-FK `replaces_part_id` with `UNIQUE`, status CHECK, RLS) **When** I add a part with category, brand, optional model and part number, install date, optional odometer, optional cost, vendor and notes **Then** it is saved (FR-16).
**And** I can link it to a Maintenance Entry (optional); deleting the entry nulls the link.
**And** a lower odometer follows the confirm flow; part odometer is optional.
**And** the cost is stored on the part (counted in Expenses by Story 5.4).

### Story 5.2: Replace a part and view the chain

As the owner,
I want to replace a part and see the whole replacement history,
So that I know how long parts last.

**Acceptance Criteria:**

**Given** RPC `vehicle_replace_part(...)` **When** I tap "Replace this part" and save the new part **Then** in one transaction the new part is inserted and the old is marked replaced with the new date/odometer (FR-17).
**And** each part is replaced at most once (no forks).
**And** part detail shows the chain oldest→newest with `partLifetimeKm()` ("lasted 22,500 km", null if an odometer is missing); `buildPartChain()` and lifetime are pure and unit-tested.

### Story 5.3: Parts list and filters

As the owner,
I want to list parts and filter by status and category,
So that I can find what's installed.

**Acceptance Criteria:**

**Then** the Parts list defaults to Installed with Installed | Replaced | All and a category filter (FR-18, UX §6.4).
**And** rows show brand/model, part number (muted mono), install date/km; replaced rows show lifetime.
**And** Parts appears in the More menu; empty state per UX-DR9.

### Story 5.4: Expense ledger and standalone expenses

As the owner,
I want one list of what I spent, including tools and other purchases,
So that nothing is missed or counted twice.

**Acceptance Criteria:**

**Given** `vehicle_expenses` and view `vehicle_expense_ledger` (security_invoker) per AD-9 **Then** maintenance costs, part costs and standalone expenses appear as ledger rows without duplicate rows (FR-19).
**And** I can add/edit/delete standalone expenses (category, amount CAD, date, vendor, notes); ledger rows from maintenance/parts link to their source for editing.
**And** editing or deleting a source changes the ledger automatically.
**And** amounts show as CAD with two decimals; category mapping follows AD-9.

### Story 5.5: Spending totals

As the owner,
I want yearly and all-time totals by category,
So that I know what the vehicle costs me.

**Acceptance Criteria:**

**Given** RPC `vehicle_spend_totals(p_vehicle_id, p_year)` (SECURITY INVOKER, `GROUP BY category`) **Then** the Expenses page shows totals for a selectable year and all time, per category (FR-20).
**And** the dashboard year-to-date figure uses the same function and equals the current-year total.
**And** the Expenses nav entry is added; totals are never summed in TS.

---

## Epic 6: Issues, History & Release Hardening

Owner can document problems, search the complete history, and Phase 1 is verified and documented.

### Story 6.1: Report and manage issues

As the owner,
I want to document a problem from first symptom to resolution,
So that I don't re-diagnose it later.

**Acceptance Criteria:**

**Given** migration `011_vehicle_issues_history.sql` creates `vehicle_issues` (status CHECK, resolution fields required iff resolved) **When** I create an issue (title, symptoms, date noticed, odometer, status, notes) **Then** it is saved; I can edit and delete it (FR-21, UJ-3).
**And** troubleshooting notes support "Add note" (dated line) and plain editing.
**And** resolving requires resolution text and date; resolved issues stay visible.
**And** the dashboard shows the open issue count (FR-4).

### Story 6.2: DTC codes

As the owner,
I want to attach trouble codes to an issue,
So that I can find the issue by code.

**Acceptance Criteria:**

**Given** `vehicle_issue_dtcs` (`UNIQUE(issue_id, code)`, CHECK `^[PBCU][0-9A-F]{4}$`) **When** I type "p0301" **Then** it normalizes to P0301 as a removable chip (UX-DR7, FR-22).
**And** invalid codes are rejected with "Use one letter (P, B, C, U) and four hex digits, e.g. P0301."; duplicates ignored with a message.
**And** optional per-code description; `normalizeDtc()` is pure and unit-tested.

### Story 6.3: Link an issue to its fix

As the owner,
I want to link a resolved issue to the repair or part that fixed it,
So that cause and fix stay together.

**Acceptance Criteria:**

**When** resolving **Then** I can link a recent Maintenance Entry or Part (not both) or use "＋ Log the repair" and return with it preselected (FR-23).
**And** the linked record shows "Resolved issue: <title>"; deleting the linked record nulls the link without failing.

### Story 6.4: Unified history timeline

As the owner,
I want one timeline of everything done to the vehicle,
So that I have its complete story.

**Acceptance Criteria:**

**Given** view `vehicle_history` (security_invoker, append-only columns) per AD-10 **Then** History shows maintenance, rotations, tire installs/removes, parts and issues newest first, grouped by month, 50 per page (FR-24, UX-DR8).
**And** each item shows type, date, odometer (omitted if none) and a summary from `describeEvent()`; tapping opens the source via `eventHref()` (pure, tested).
**And** tread readings and standalone expenses are not events.
**And** History nav entry is live; empty state per UX-DR9.

### Story 6.5: Search and filter history

As the owner,
I want to search and filter history,
So that I can find any job or code in seconds.

**Acceptance Criteria:**

**Given** the timeline **When** I filter by type(s), date range and odometer range and search text **Then** filters combine with AND in SQL and results page correctly (FR-25).
**And** search matches notes, titles, symptoms, DTCs, brands and part numbers; searching "P0301" returns the issue; `escapeLike()` is pure and tested.
**And** active filters show as removable chips; the filter sheet shows live result count and "Clear all"; no-results state offers "Clear filters" (UX-DR8).

### Story 6.6: Phase 1 hardening, docs and acceptance

As the owner,
I want Phase 1 verified end to end and documented,
So that I can trust and maintain it.

**Acceptance Criteria:**

**Given** all epics done **Then** UJ-1, UJ-2 and UJ-3 are walked through on a 375 px viewport with the real Carnival data and pass.
**And** RLS is verified for every vehicle table, view and RPC with a second account.
**And** `bmad-review-edge-case-hunter` and `bmad-qa-generate-e2e-tests` findings are triaged.
**And** a user guide and data-model note exist (Paige), `project-context.md` is generated, and a short backup note is recorded (no export until Phase 2).
**And** `npm run lint`, `npm test`, `npm run build` pass; John accepts against the PRD and runs a retrospective; Phase 2 is re-prioritised.
