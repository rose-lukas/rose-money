# Vehicle Management App — Delivery Plan

**Owner:** John (PM) · **Status:** Sprint 0 complete (planning done) — next: Sprint 1, Story 1.1 · **App slug:** `vehicle` (Rose launcher tile, route `/vehicle`)

## 1. Goal

A Rose home app to manage the household's vehicle(s): know the current state at a glance, log everything done to the car, track tires, never miss maintenance, and see what it all costs. Built as a new app inside the existing Rose shell (like Freezer/Money), not a separate project.

## 2. Scope & Phasing

| Phase | Features | Rationale |
|---|---|---|
| **Phase 1 — Core (build now)** | 1 Dashboard · 2 Maintenance log · 3 Tire management · 4 Tire rotation · 5 Service intervals & status (no reminders) · 6 Parts & components · 7 Expenses · 8 Issues & diagnostics · 9 Maintenance history | The daily-use heart of the app |
| **Phase 2 — Later** | 10 Photos & documents · 11 Mileage tracking reports · 12 Reports & statistics · 13 Parts inventory & shopping list · 14 Backup & export (PDF/CSV) | Builds on Phase 1 data; no Phase 1 rework if the data model is right |

Phase 1 is designed so Phase 2 is additive: every record table gets an `attachments`-ready shape, every cost is stored numerically per record, and every odometer reading is stored with its record (so reports in 11/12 need no migrations).

### Phase 1 feature definitions (MVP cut)

1. **Dashboard** — vehicle selector, current odometer (quick-update), vehicle overview (make/model/year/plate/VIN), last maintenance per service type, overall maintenance status (OK / due soon / overdue), active tire set, open issues count, YTD spend.
2. **Maintenance log** — entries by type (oil change, brakes, fluids, repair, inspection, other); date, odometer km, cost, shop/DIY, notes. Updates odometer.
3. **Tire management** — tire sets (summer/winter/all-season), brand, model, size, DOT/purchase date, installed/removed dates, active flag, accumulated km (derived from odometer at install/removal), tread-depth readings over time.
4. **Tire rotation** — rotation records: date, odometer, location, pattern (front↔rear, cross, etc.), position map per tire (FL/FR/RL/RR/spare), notes.
5. **Service intervals & status** — *(reminders descoped: no notifications, no reminders list)*. Per-vehicle editable interval per service type: every X km and/or Y months, **whichever comes first**. Used only to compute the dashboard maintenance status (OK / due soon / overdue) from the last matching log entry. Defaults seeded from typical Kia Canada values (Appendix A), editable per vehicle.
6. **Parts & components** — installed part: category, brand, model, part number, install date/odometer, status (installed/replaced), replacement history chain (links to previous part); optionally linked to a maintenance entry.
7. **Expenses** — cost line items tied to category (maintenance, parts, repair, tools, other); date, amount, vendor; totals by vehicle/year. Maintenance and parts costs roll up automatically; tools/other entered standalone.
8. **Issues & diagnostics** — issue: title, symptoms, date noticed, odometer, status (open/diagnosing/resolved); DTC codes (multiple); troubleshooting notes; resolution (links to maintenance entry/part).
9. **Maintenance history** — unified chronological timeline of maintenance, tire rotations, tire changes, part installs, issues; full-text search + filters (type, date range, odometer range, vehicle, text).

### Assumptions (call out if wrong)

- Distance in **km**, currency **CAD** (formatting via `src/lib/format.ts`).
- Current fleet is **one vehicle: 2022 Kia Carnival**, but the app supports multiple vehicles (selector), sharing the household `account_id` scoping used by Freezer/Money. With one vehicle, the selector is hidden/auto-selected.
- **Tires are tracked per tire set** (not per individual tire). Tread depth is recorded per set; rotation records store pattern + location, not per-tire identity.
- **No reminders** of any kind (no email/push/in-app reminder list). Editable service intervals exist only to drive dashboard status.
- Mobile-first UI consistent with existing Rose apps.
- Attachments (10) use Supabase Storage later, mirroring the `freezer-items` bucket approach.

## 3. Technical Approach (inputs for Winston)

- Next.js App Router routes under `src/app/(rose)/vehicle/…`, server actions in `actions.ts` per route (pattern: `freezer/actions.ts`).
- Register in `src/lib/apps/registry.tsx` (`ROSE_APPS`) with icon + gradient.
- Supabase migration `006_vehicle.sql` (and follow-ups) with RLS `account_id IN (SELECT user_account_ids())`, matching `004_freezer.sql`.
- Components in `src/components/vehicle/`; shared types in `src/components/vehicle/types.ts`.
- Core domain logic (service-status due-calculation, tire accumulated-km, odometer reconciliation) as pure functions in `src/lib/vehicle/` so they can be unit-tested.
- **Key design decisions to settle in architecture:**
  - Single `odometer_readings` source of truth vs. odometer stored per record (recommend: per-record + vehicle `current_odometer` updated by max reading, with validation that readings don't regress without confirmation).
  - Unified history: SQL view/union vs. app-level merge (recommend SQL view `vehicle_history`).
  - Tire accumulated km derivation approach.
  - Service-status "whichever comes first" evaluation (computed at read time, no scheduling/jobs).
- Project currently has **no test runner**; Winston to recommend a minimal one (Vitest) for pure domain logic only.

## 4. Agent Roster & Responsibilities

| Agent | Role in this project |
|---|---|
| 📋 **John** (PM) | PRD, epics/stories, sequencing, scope control, readiness gate, acceptance sign-off |
| 📊 **Mary** (Analyst) | Requirements deep-dive per feature: fields, edge cases, service-interval defaults, domain research on maintenance schedules |
| 🏗️ **Winston** (Architect) | Data model, migrations, RLS, module layout, domain-logic design, test strategy |
| 🎨 **Sally** (UX) | Navigation, mobile flows, dashboard design, forms, status visual language |
| 💻 **Amelia** (Dev) | Implementation of every story, tests, lint/build green |
| 📚 **Paige** (Tech Writer) | User guide, data-model docs, project-context update, changelog |

## 5. Chronological Work Plan

Each step lists **owner → action (BMad skill)**, output, and dependency. Steps within a sprint can overlap only where "Depends on" allows.

### Sprint 0 — Planning & Design (no code)

| # | Owner | Task | Skill | Output | Depends on |
|---|---|---|---|---|---|
| 0.1 | John | Write Vehicle App PRD (Phase 1 + roadmap for Phase 2) | `bmad-prd` | `planning-artifacts/prd-vehicle.md` | this plan |
| 0.2 | Mary | Requirements & domain research: field lists, sanity-check of Appendix A default intervals (light touch, accuracy not critical), DTC format, rotation-pattern conventions | `bmad-domain-research` / `bmad-agent-analyst` | research notes in `docs/` | 0.1 (parallel OK) |
| 0.3 | Sally | UX spec: navigation map, dashboard, log/tire/rotation/service-intervals/parts/expense/issue/history flows, status colors, empty states | `bmad-ux` | `planning-artifacts/ux-vehicle.md` | 0.1, 0.2 |
| 0.4 | Winston | Architecture spine: ERD, migration plan, RLS, route/module layout, domain-logic contracts, test strategy; settle design decisions in §3 | `bmad-architecture` | `planning-artifacts/architecture-vehicle.md` | 0.1, 0.2 |
| 0.5 | John | Epics & stories (Phase 1 detailed, Phase 2 outlined) | `bmad-create-epics-and-stories` | `epics-and-stories-vehicle.md` | 0.3, 0.4 |
| 0.6 | John | Implementation-readiness gate | `bmad-check-implementation-readiness` | go/no-go | 0.5 |
| 0.7 | Amelia | Generate project context for AI rules (vehicle conventions) | `bmad-generate-project-context` | `project-context.md` | 0.4 |
| 0.8 | John | Sprint planning, story status tracking | `bmad-sprint-planning` | `implementation-artifacts/sprint-status.yaml` | 0.6 |

### Sprint 1 — Foundation, Vehicles, Odometer, Dashboard shell (Feature 1)

| # | Owner | Story |
|---|---|---|
| 1.1 | Amelia | Migration `006_vehicle.sql`: `vehicles` (+ odometer, units), RLS; base types |
| 1.2 | Amelia | Register app on launcher, `/vehicle` layout + navigation shell (per Sally's spec) |
| 1.3 | Amelia | Vehicle CRUD (add/edit/archive), vehicle selector, multi-vehicle context |
| 1.4 | Amelia | Odometer quick-update with regression guard |
| 1.5 | Amelia | Dashboard v1: overview card, odometer, placeholders for last-maintenance/status (wired in later sprints) |
| 1.6 | Amelia | Set up Vitest for `src/lib/vehicle/` pure logic; lint + build green |
| 1.R | Amelia→John | Story review via `bmad-code-review`; John accepts against ACs |

### Sprint 2 — Maintenance Log (Feature 2)

| # | Owner | Story |
|---|---|---|
| 2.1 | Amelia | Migration: `maintenance_entries` (type, date, odometer, cost, vendor/DIY, notes) |
| 2.2 | Amelia | Add/edit/delete maintenance entry form (all 6 types), updates vehicle odometer |
| 2.3 | Amelia | Maintenance list per vehicle (reverse-chronological) |
| 2.4 | Amelia | Dashboard: "last maintenance per type" wired in |
| 2.R | Review | Code review + acceptance |

### Sprint 3 — Tires & Rotation (Features 3 & 4)

| # | Owner | Story |
|---|---|---|
| 3.1 | Amelia | Migration: `tire_sets`, `tire_tread_readings`, `tire_installations` |
| 3.2 | Amelia | Tire set CRUD (type, brand, model, size, purchase date) |
| 3.3 | Amelia | Install/remove set flow; accumulated km derived (pure function + tests) |
| 3.4 | Amelia | Tread-depth readings (per set/date) + trend display |
| 3.5 | Amelia | Migration: `tire_rotations` (+ position map) |
| 3.6 | Amelia | Rotation record form: date, odometer, location, pattern, position map; rotation list |
| 3.7 | Amelia | Dashboard: active tire set + last rotation/km since rotation |
| 3.R | Review | Code review + acceptance |

### Sprint 4 — Service Intervals & Maintenance Status (Feature 5, reminders descoped)

| # | Owner | Story |
|---|---|---|
| 4.1 | Amelia | Migration: `service_intervals` (vehicle, service type, interval km, interval months), seeded with Appendix A defaults |
| 4.2 | Amelia | Due-calculation pure function: "whichever comes first", tested for km-only, time-only, both, never-done |
| 4.3 | Amelia | Editable intervals UI (per vehicle, reset to default) |
| 4.4 | Amelia | Dashboard maintenance status live (OK / due soon / overdue), driven by last matching maintenance/rotation entry |
| 4.R | Review | Code review + acceptance |

### Sprint 5 — Parts & Expenses (Features 6 & 7)

| # | Owner | Story |
|---|---|---|
| 5.1 | Amelia | Migration: `vehicle_parts` (brand, model, part no., install date/odometer, status, `replaces_part_id`) |
| 5.2 | Amelia | Part CRUD, link to maintenance entry, replacement-history view |
| 5.3 | Amelia | Migration: `vehicle_expenses` (category, amount, vendor, date); maintenance/parts costs roll up |
| 5.4 | Amelia | Expense entry (parts purchases, repairs, tools) + list |
| 5.5 | Amelia | Spending totals per vehicle / year on dashboard and expenses page |
| 5.R | Review | Code review + acceptance |

### Sprint 6 — Issues & Unified History (Features 8 & 9) + Hardening

| # | Owner | Story |
|---|---|---|
| 6.1 | Amelia | Migration: `vehicle_issues`, `issue_dtc_codes` |
| 6.2 | Amelia | Issue CRUD: symptoms, DTCs, troubleshooting notes, status, resolution link |
| 6.3 | Amelia | `vehicle_history` view + timeline page |
| 6.4 | Amelia | Search + filters (type, date, odometer range, text) |
| 6.5 | Amelia | Cross-feature QA pass (`bmad-qa-generate-e2e-tests`), edge cases (`bmad-review-edge-case-hunter`) |
| 6.6 | Paige | User guide, data-model doc, update project context, changelog |
| 6.7 | John | Phase 1 acceptance, retrospective (`bmad-retrospective`), Phase 2 re-prioritization |

### Phase 2 (outline — planned after Phase 1 retro)

Order by dependency: **10 Attachments** (storage bucket, per-record attach) → **11 Mileage reports** → **12 Reports & stats** (charts via recharts, already installed) → **13 Parts inventory/shopping list** → **14 Backup/export** (CSV first, then PDF). Same agent flow per epic: Mary/Sally/Winston short spec → Amelia build → review.

## 6. Definition of Done (every story)

- Acceptance criteria met and demoed on mobile viewport.
- Migration applied to dev Supabase; RLS verified (other-account data inaccessible).
- `npm run lint` and `npm run build` pass; unit tests pass for pure logic.
- Code review done via `bmad-code-review`; findings resolved.
- Sprint status updated.

## 7. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Odometer inconsistencies (typos, regressions) | Validate on entry; confirm-on-decrease; keep per-record odometer |
| Dashboard depends on later features | Build shell in Sprint 1, wire widgets as features land |
| Status-calculation bugs | Pure function + exhaustive unit tests (Sprint 4) |
| Scope creep from Phase 2 | Phase 2 locked until Phase 1 acceptance; data model made additive-ready |
| Free-tier Supabase limits | Attachments deferred; images compressed when added |

## 8. Decisions Log

- Vehicles: one now (2022 Kia Carnival), multi-vehicle capable.
- Tires: per set only.
- Reminders: descoped entirely; intervals kept only for dashboard status (assumption — tell John if you want intervals dropped too and the dashboard to show "last done" only).
- Currency: CAD. Intervals: editable, seeded with standard values; exact accuracy not required.

## Appendix A — Default Service Intervals (seed values, editable)

Approximate typical Kia Canada values for a 2022 Carnival (3.5L V6); **not verified against the owner's manual** — online research was skipped by owner decision. Whichever comes first.

| Service | km | Months |
|---|---|---|
| Engine oil & filter | 8,000 | 6 |
| Tire rotation | 8,000 | 6 |
| Brake inspection (pads/rotors) | 16,000 | 12 |
| Cabin air filter | 20,000 | 12 |
| General inspection | 20,000 | 12 |
| Wiper blades | — | 12 |
| Engine air filter | 40,000 | 24 |
| Brake fluid | 60,000 | 36 |
| Transmission fluid | 100,000 | 60 |
| Coolant | 120,000 | 60 |
| Spark plugs | 100,000 | 72 |
| Battery check | — | 24 |

## Appendix B — Sprint 0 Outputs (done 2026-12-04)

| Task | Owner | Artifact |
|---|---|---|
| 0.1 PRD | John | `prds/prd-finance-2026-12-04/prd.md` (+ `addendum.md`) |
| 0.2 Interval sanity check | skipped by owner decision | addendum defaults used as-is |
| 0.3 UX spec | Sally | `ux-vehicle.md` |
| 0.4 Architecture | Winston | `architecture-vehicle.md` |
| 0.5 Epics & stories | John | `epics-vehicle.md` (6 epics, 29 stories) |
| 0.8 Sprint plan | John | `../implementation-artifacts/sprint-status.yaml` |

Remaining before Sprint 1: 0.7 project context (Amelia, optional) · readiness gate 0.6 (covered by FR coverage map; run `bmad-check-implementation-readiness` if desired). Epic numbering now equals sprint numbering (Epic N = Sprint N). Next action: Amelia runs `bmad-create-story` / `bmad-dev-story` for Story 1.1.
