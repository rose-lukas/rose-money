---
title: Rose Vehicle
status: final
created: 2026-12-04
updated: 2026-12-04
---

# PRD: Rose Vehicle
*Working title — confirm.*

## 0. Document Purpose

This PRD defines Phase 1 of the Vehicle app for the Rose household app suite (alongside Money and Freezer). It is for the owner (as PM and builder) and the downstream BMad workflows (UX, architecture, epics and stories, dev). Vocabulary is anchored in the Glossary; features are grouped with globally numbered FRs nested under them; inferred points are tagged `[ASSUMPTION]` and indexed in §9. It builds on [vehicle-app-plan.md](../vehicle-app-plan.md) (sprint sequencing, agent roster) and does not duplicate it. Technical hints live in `addendum.md`.

## 1. Vision

Rose Vehicle is the household's single place to know the state of its vehicle(s) and everything ever done to them. Open it and see the current odometer, when each kind of service was last done, and whether anything is due. Log every oil change, repair, tire swap and part, with date, odometer and cost, and find it again later.

Today this lives in memory, receipts and the glovebox. The result is guessing when the oil was last changed, which tires are on the car, and what a vehicle really costs to run. Rose Vehicle replaces that with a fast, mobile-first log that takes seconds to fill in at the garage or on the driveway.

Phase 1 covers the daily core: dashboard, maintenance log, tire sets and rotations, service intervals, parts, expenses, issues and diagnostics, and a searchable history. Attachments, reports and export come later and are deliberately not built now.

## 2. Target User

### 2.1 Jobs To Be Done
- When I finish any work on the car, I want to record it in under a minute so the record is complete.
- When I wonder "is the car due for anything?", I want one glance to tell me.
- When winter or summer arrives, I want to know which tire set is on, how worn it is and how far it has gone.
- When something breaks or a warning light comes on, I want to keep symptoms, codes and what fixed it, so I don't re-diagnose later.
- When I want to know what the car costs me, I want totals per year, without a spreadsheet.

### 2.2 Non-Users (v1)
Not for fleet or business use, mechanics or shops, or anyone outside the household. Access follows the existing Rose household account.

### 2.3 Key User Journeys

- **UJ-1. Lukas logs an oil change from the driveway.**
  - **Persona + context:** Lukas, owner of a 2022 Kia Carnival, just did an oil change himself and is still in the garage.
  - **Entry state:** Logged in to Rose on his phone; Vehicle app has one Vehicle.
  - **Path:** Opens Vehicle → dashboard shows Odometer 61,200 km and "Oil change: due soon" → taps Log maintenance → picks type Oil change → odometer prefilled with current value, edits to 61,350 → enters cost 78.40 CAD, note "5W-30, OEM filter" → saves.
  - **Climax:** Dashboard now shows Odometer 61,350 km, Oil change "last done today at 61,350 km", status OK.
  - **Resolution:** Entry appears at the top of History.
  - **Edge case:** he mistypes 16,350; the app warns the value is lower than the current odometer and asks to confirm.

- **UJ-2. Lukas swaps to winter tires.**
  - **Persona + context:** First snow is forecast; Lukas has a Summer set on the car and a Winter set stored.
  - **Entry state:** On the Tires screen.
  - **Path:** Opens Winter set → taps Install on vehicle with date and odometer → app removes the Summer set at the same odometer → optionally records tread depth for the Winter set.
  - **Climax:** Dashboard shows Winter set active with accumulated km; Summer set shows its final accumulated km.
  - **Resolution:** Both swaps appear in History.

- **UJ-3. Lukas tracks down a recurring noise.**
  - **Persona + context:** The Carnival makes a rattle at low speed and a check-engine light appeared once.
  - **Entry state:** On the Issues screen.
  - **Path:** Creates an Issue with symptoms and a DTC (P0301) → adds troubleshooting notes over several days → status Diagnosing → finds a loose heat shield, logs a repair and links it → marks Resolved.
  - **Climax:** The Issue shows symptoms, codes, notes and the linked repair in one place.
  - **Resolution:** Next time the light appears he can search History for the code.

## 3. Glossary

- **Vehicle** — A car the household tracks (e.g. 2022 Kia Carnival). Belongs to a household account. Has make, model, year, plate, VIN (optional), a current Odometer and units km.
- **Odometer** — The Vehicle's distance reading in km. Each record that carries a reading stores its own. The Vehicle's current Odometer is the highest accepted reading.
- **Maintenance Entry** — A record of work done on a Vehicle: Service Type, date, Odometer reading, cost (CAD), vendor or DIY, notes.
- **Service Type** — A category of work: oil change, brakes, fluids, repair, inspection, other. Service Types used for intervals are a finer list (see Service Interval).
- **Service Interval** — Per-Vehicle, editable rule for a Service Type: every X km and/or Y months, whichever comes first. Seeded with standard defaults.
- **Maintenance Status** — Computed per Service Interval: OK, Due soon, or Overdue, from the last matching Maintenance Entry (or Tire Rotation) and the current Odometer and date.
- **Tire Set** — A group of tires treated as one unit (e.g. "Winter 2024"): season (summer, winter, all-season), brand, model, size, purchase date. Tires are tracked per set, never per individual tire.
- **Installation** — A period during which a Tire Set is on a Vehicle: install date and Odometer, optional removal date and Odometer.
- **Accumulated km** — Distance a Tire Set has covered: sum over its Installations of (removal or current Odometer) minus install Odometer.
- **Tread Reading** — A tread-depth measurement (mm) for a Tire Set on a date.
- **Tire Rotation** — A record of rotating a Tire Set: date, Odometer, location, pattern, notes.
- **Part** — A component installed on a Vehicle: category, brand, model, part number, install date and Odometer, status (installed or replaced). A replacement links to the Part it replaced, forming a replacement history.
- **Expense** — A cost record: category (maintenance, parts, repair, tools, other), amount in CAD, date, vendor. Costs on Maintenance Entries and Parts count as Expenses.
- **Issue** — A tracked problem: title, symptoms, date noticed, Odometer, status (open, diagnosing, resolved), DTCs, troubleshooting notes, resolution.
- **DTC** — Diagnostic trouble code (e.g. P0301) attached to an Issue.
- **History** — The unified chronological timeline of Maintenance Entries, Tire Rotations, Installations, Parts and Issues for a Vehicle.

## 4. Features

### 4.1 Vehicle Dashboard
**Description:** The landing screen of the app. Shows the selected Vehicle's overview, current Odometer, last maintenance per Service Type, overall Maintenance Status, active Tire Set, open Issues and year-to-date spend. With one Vehicle the selector is hidden and that Vehicle is auto-selected. Realizes UJ-1, UJ-2.

**Functional Requirements:**

#### FR-1: Manage Vehicles
User can add, edit and archive Vehicles. Realizes UJ-1.

**Consequences (testable):**
- A Vehicle requires make, model, year and starting Odometer.
- Archived Vehicles disappear from the selector and dashboard but their History remains viewable.
- Vehicles are visible only to members of the owning household account.

#### FR-2: Vehicle selector
With two or more active Vehicles, User can switch the Vehicle all Vehicle screens operate on.

**Consequences (testable):**
- With exactly one active Vehicle, no selector is shown.
- The last selected Vehicle is remembered across sessions. `[ASSUMPTION: per-device storage is fine]`

#### FR-3: Update Odometer
User can update the Vehicle's current Odometer directly from the dashboard. Realizes UJ-1.

**Consequences (testable):**
- A value lower than the current Odometer triggers a confirmation before saving.
- Any record saved with a higher Odometer raises the Vehicle's current Odometer to that value.

#### FR-4: Dashboard summary
User sees on one screen: Vehicle overview, current Odometer, last Maintenance Entry per Service Type (date, km), overall Maintenance Status, active Tire Set with Accumulated km, open Issue count, and year-to-date spend in CAD.

**Consequences (testable):**
- Overall status is the worst status among the Vehicle's Service Intervals.
- Service Types never logged show "No record".
- The dashboard is usable at 375 px width without horizontal scrolling.

### 4.2 Maintenance Log
**Description:** Create and manage Maintenance Entries for oil changes, brake jobs, fluid changes, repairs, inspections and other work. Realizes UJ-1, UJ-3.

**Functional Requirements:**

#### FR-5: Create, edit, delete Maintenance Entry
User can record a Maintenance Entry with Service Type, date, Odometer, cost (CAD, optional), vendor or DIY, and notes. Realizes UJ-1.

**Consequences (testable):**
- Date defaults to today; Odometer defaults to the Vehicle's current Odometer.
- Saving updates the Vehicle's current Odometer per FR-3 rules.
- A non-zero cost creates or updates the corresponding Expense (FR-19); deleting the entry removes it.
- Future dates are rejected. `[ASSUMPTION]`

#### FR-6: List Maintenance Entries
User can view Maintenance Entries for a Vehicle newest first, filtered by Service Type.

**Consequences (testable):**
- Each row shows type, date, Odometer, and cost.

### 4.3 Tire Management
**Description:** Track Tire Sets (summer, winter, all-season), when each is on or off the Vehicle, how far it has gone and its tread depth. Per set, never per tire. Realizes UJ-2.

**Functional Requirements:**

#### FR-7: Manage Tire Sets
User can add, edit and archive Tire Sets with season, brand, model, size and purchase date.

**Consequences (testable):**
- Size is free text (e.g. 235/60R18). `[ASSUMPTION]`
- A Tire Set belongs to one Vehicle.

#### FR-8: Install and remove a Tire Set
User can install a Tire Set on a Vehicle with date and Odometer, and remove it with date and Odometer. Realizes UJ-2.

**Consequences (testable):**
- Installing a Tire Set while another is installed on that Vehicle prompts to remove the other at the same date and Odometer.
- At most one Tire Set is installed on a Vehicle at a time.
- Each Installation is retained for history.

#### FR-9: Accumulated km
User sees each Tire Set's Accumulated km.

**Consequences (testable):**
- For an installed set, it uses the Vehicle's current Odometer as the end point.
- Multiple Installations of the same set sum.

#### FR-10: Tread Readings
User can record a Tread Reading (mm, date) for a Tire Set and view readings over time.

**Consequences (testable):**
- Readings list newest first and show change from the previous reading.

### 4.4 Tire Rotation Tracking
**Description:** Log rotations of the installed Tire Set. Pattern and location are recorded, but individual tire positions are not.

**Functional Requirements:**

#### FR-11: Record a Tire Rotation
User can record a Tire Rotation with date, Odometer, pattern (e.g. front-to-back, cross, other), location (free text, e.g. "Home", "Canadian Tire") and notes.

**Consequences (testable):**
- Applies to the currently installed Tire Set by default; the Tire Set is stored on the record.
- Saving updates the Vehicle's current Odometer per FR-3 rules.

#### FR-12: Rotation list and last rotation
User can list Tire Rotations for a Vehicle, and the dashboard and Tires screen show km since the last rotation.

**Consequences (testable):**
- With no rotation recorded, "No record" is shown.

### 4.5 Service Intervals & Maintenance Status
**Description:** Replaces the originally proposed reminders feature, which is **dropped**. There are no notifications, emails, pushes or reminder lists. Editable per-Vehicle Service Intervals exist only to compute Maintenance Status on the dashboard. `[ASSUMPTION: intervals still wanted; owner may drop them and show "last done" only]` Realizes UJ-1.

**Functional Requirements:**

#### FR-13: Default Service Intervals
When a Vehicle is created, it is seeded with default Service Intervals (km and months).

**Consequences (testable):**
- Defaults cover: engine oil and filter, tire rotation, brake inspection, cabin air filter, general inspection, wiper blades, engine air filter, brake fluid, transmission fluid, coolant, spark plugs, battery check (values in `addendum.md`).
- Default values are typical standards and need not match the owner's manual exactly.

#### FR-14: Edit Service Intervals
User can edit, add, disable or reset to default any Service Interval for a Vehicle.

**Consequences (testable):**
- An interval may have km only, months only, or both.
- Reset restores the seeded default.

#### FR-15: Compute Maintenance Status
For each enabled Service Interval, the system computes Maintenance Status from the last matching record.

**Consequences (testable):**
- Due date and due km are last done + interval; with both set, the earlier one applies (whichever comes first).
- Overdue when current Odometer or today passes the due value; Due soon within 10% of the interval (or 30 days) of it. `[ASSUMPTION: thresholds]`
- Never done: status is "No record", not Overdue.
- Tire rotation intervals use Tire Rotation records; all others use Maintenance Entries of the matching Service Type. `[ASSUMPTION: Maintenance Entries carry a specific service subtype to match intervals, e.g. oil change vs. brakes]`

### 4.6 Parts & Components Tracking
**Description:** Track parts installed on a Vehicle and their replacement history.

**Functional Requirements:**

#### FR-16: Manage Parts
User can record a Part with category, brand, model, part number, install date, install Odometer, cost (optional) and notes.

**Consequences (testable):**
- Part number and model are optional.
- A Part may be linked to a Maintenance Entry.
- A non-zero cost creates an Expense per FR-19.

#### FR-17: Replace a Part
User can mark a Part as replaced by a new Part, creating a replacement chain.

**Consequences (testable):**
- The old Part gets status replaced with replacement date and Odometer.
- The Part detail shows the full chain oldest to newest, with km each Part lasted.

#### FR-18: List Parts
User can list a Vehicle's Parts, filter installed vs. replaced, and filter by category.

### 4.7 Expense Tracking
**Description:** Total vehicle running cost in CAD: maintenance, parts, repairs, tools and other.

**Functional Requirements:**

#### FR-19: Record and roll up Expenses
User can record standalone Expenses (category, amount, date, vendor, notes). Costs entered on Maintenance Entries and Parts appear as Expenses automatically without double entry.

**Consequences (testable):**
- Amounts display in CAD to two decimals.
- Editing or deleting the source record updates or removes its Expense.
- Standalone Expenses cover tools and other purchases not tied to a record.

#### FR-20: Spending totals
User can see total spend per Vehicle for a selected year and all time, broken down by category.

**Consequences (testable):**
- The dashboard year-to-date figure equals the selected-year total for the current year.

### 4.8 Issue & Diagnostic Tracking
**Description:** Document problems from first symptom through resolution. Realizes UJ-3.

**Functional Requirements:**

#### FR-21: Manage Issues
User can create, edit and delete Issues with title, symptoms, date noticed, Odometer, status and troubleshooting notes. Realizes UJ-3.

**Consequences (testable):**
- Status moves open, diagnosing, resolved; resolved Issues stay visible.
- Resolving records a resolution text and date.

#### FR-22: DTCs on an Issue
User can attach multiple DTCs to an Issue, each with optional description.

**Consequences (testable):**
- Codes are stored uppercase and validated as one letter (P, B, C, U) plus four hex digits; invalid codes are rejected with a message.

#### FR-23: Link resolution
User can link an Issue to the Maintenance Entry or Part that resolved it.

**Consequences (testable):**
- The linked record shows which Issue it resolved.

### 4.9 Maintenance History
**Description:** One chronological, searchable, filterable timeline of everything done to a Vehicle.

**Functional Requirements:**

#### FR-24: Unified timeline
User can view History for a Vehicle newest first, combining Maintenance Entries, Tire Rotations, Installations (tire swaps), Parts and Issues.

**Consequences (testable):**
- Each item shows type, date, Odometer (if any), and a one-line summary; tapping opens the source record.

#### FR-25: Search and filter History
User can filter History by record type, date range and Odometer range, and search free text across notes, titles, symptoms, DTCs, brands and part numbers.

**Consequences (testable):**
- Filters combine with AND; clearing returns the full list.
- Searching "P0301" returns the Issue carrying that code.

**Cross-feature notes:** Phase 2 features need no rework of Phase 1 data: every record stores Odometer and cost, so mileage reports, statistics and exports can be added later.

## 5. Non-Goals (Explicit)
- No reminders or notifications of any kind (email, push, in-app reminder list).
- No per-tire tracking; only Tire Sets.
- No fleet, business, or mileage-for-tax features.
- No integration with OBD readers, dealer systems or connected-car APIs.
- No multi-currency or imperial units (CAD and km only in v1).
- No sharing outside the existing household account.

## 6. MVP Scope

### 6.1 In Scope
- Features 4.1 through 4.9 (original features 1 to 9, with reminders reduced to Service Intervals).
- Multi-Vehicle capable, initially one Vehicle (2022 Kia Carnival).
- Mobile-first UI consistent with existing Rose apps; launcher tile and `/vehicle` route.

### 6.2 Out of Scope for MVP
- Photos and documents attachments (10), mileage tracking reports (11), reports and statistics (12), parts inventory and shopping list (13), data backup and export to PDF/CSV (14): all deferred to Phase 2, in that order. `[NOTE FOR PM: backup/export may become more urgent once real data accumulates; revisit after Phase 1 acceptance.]`
- Reminders: dropped, not deferred.

## 7. Success Metrics

Hobby/household scale: success means the owner keeps using it and stops relying on memory or paper.

**Primary**
- **SM-1**: Every Maintenance Entry, tire swap and rotation for the Carnival is recorded in the app for 6 months. Validates FR-5, FR-8, FR-11.
- **SM-2**: Logging a standard Maintenance Entry takes under 60 seconds on a phone. Validates FR-3, FR-5.

**Secondary**
- **SM-3**: The dashboard answers "what's due?" without opening any other screen. Validates FR-4, FR-15.

**Counter-metrics (do not optimize)**
- **SM-C1**: Number of fields filled per entry. Do not push for completeness at the cost of logging speed. Counterbalances SM-2.

## 8. Open Questions
Resolved by PM default (owner can override):
1. Service Intervals are kept (drive dashboard status only).
2. Maintenance Entries carry a subtype (e.g. oil change, brake pads, cabin filter) so intervals can match; subtype list is a UX/architecture detail.
3. "Due soon" threshold stays at 10% of the interval or 30 days.

## 9. Assumptions Index
- §4.1 FR-2 — selected Vehicle remembered per device.
- §4.2 FR-5 — future-dated entries rejected.
- §4.3 FR-7 — tire size is free text.
- §4.5 — intervals retained only to drive dashboard status (confirmed by PM default).
- §4.5 FR-15 — Due soon threshold (10% of interval or 30 days).
- §4.5 FR-15 — Maintenance Entries carry a subtype for interval matching.
