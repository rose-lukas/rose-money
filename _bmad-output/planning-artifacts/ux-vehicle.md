---
title: Rose Vehicle — UX Spec (Phase 1)
status: final
author: Sally (UX)
created: 2026-12-04
updated: 2026-12-04
sources:
  - prds/prd-finance-2026-12-04/prd.md   # UJ-1..3, FR-1..25
  - vehicle-app-plan.md
mode: fast path (autonomous; no mocks rendered — spec tables only; decisions tagged [ASSUMPTION])
---

# Rose Vehicle — UX Spec

Single-file spec combining experience (IA, behaviour, states, a11y) and the minimal visual deltas. Visual identity is **inherited** from the Rose shell and Money app; nothing here introduces a new brand. Where this doc conflicts with a later mock, this doc wins.

## 1. Foundation

- **Form factor:** mobile-first web app (375 px baseline), scales up to a desktop sidebar layout at `sm` (≥640 px). Used one-handed at the garage/driveway.
- **Shell reuse:** `(rose)/layout.tsx` → `PlatformShell` (sticky 56 px header, theme toggle, avatar). Vehicle adds `src/app/(rose)/vehicle/layout.tsx` → `VehicleShell`, a clone of `MoneyShell`: content wrapper `sm:ml-56 px-4 py-5 pb-24 sm:px-6 sm:pb-6`, fixed bottom nav (`sm:hidden`, `safe-bottom`, `border-t bg-background/80 backdrop-blur-lg`), fixed desktop sidebar (`w-56`, active = `bg-primary text-primary-foreground`).
- **Look:** follows **Money** (clean shadcn neutral, `rounded-lg/xl` cards, `text-muted-foreground` secondary text, lucide-style 20 px stroke-2 inline SVG icons), **not** Freezer's doodle/chunky-border style. Dark mode via existing `.dark` tokens; every status colour below has a dark variant.
- **Launcher tile:** `ROSE_APPS` entry `{ id:"vehicle", name:"Vehicle", href:"/vehicle", description:"Maintenance, tires & costs", icon: CarIcon, color:"from-amber-400 to-orange-600" }` (distinct from emerald Money, sky Freezer). [ASSUMPTION: colour]
- **Primitives:** existing `Button` (`components/ui/button.tsx`). Other primitives (Input, Select, Sheet, Dialog, Chip/Badge, Tabs) are added under `components/ui/` shadcn/base-ui style as needed; Freezer's `Modal` is **not** reused (doodle styling) — use a bottom **Sheet** on mobile, centred Dialog on ≥`sm`.

### Formatting (all via `src/lib/format.ts`, locale `en-CA`)
| Thing | Format | Example |
|---|---|---|
| Money | `formatCurrency` (CAD, 2 dp, `$` sign) | `$78.40` |
| Distance | `Intl.NumberFormat("en-CA")` integer + thin space + `km` | `61,350 km` |
| Distance delta | signed/“since” | `+8,000 km`, `4,120 km since` |
| Date | `formatDate` (`Dec 4, 2026`); relative helper for ≤14 days: “today”, “3 days ago” | |
| Months interval | `6 mo` ; km+months → `8,000 km / 6 mo` | |
| Tread | `mm` one decimal | `6.5 mm` |
| Odometer input | `inputMode="numeric"`, no decimals, thousands separators rendered on blur only | |
| Amount input | `inputMode="decimal"`, `$` prefix adornment, 2 dp on blur | |
Numbers use `tabular-nums` wherever they align in columns.

## 2. Information Architecture

### 2.1 Route map (`/vehicle/...`)
```
/vehicle                       Dashboard
/vehicle/log                   Maintenance: list (FR-6) ; /log/new ; /log/[id] (edit)
/vehicle/tires                 Tire sets + active set + rotations summary
  /tires/new  /tires/[setId]   Set detail: installs, tread, rotations ; /tires/[setId]/edit
  /tires/rotation/new          Record rotation
/vehicle/parts                 Parts list (FR-18) ; /parts/new ; /parts/[id] (chain)
/vehicle/expenses              Totals + list (FR-19/20) ; /expenses/new
/vehicle/issues                Issue list ; /issues/new ; /issues/[id]
/vehicle/history               Unified timeline + search/filters (FR-24/25)
/vehicle/intervals             Service intervals editor (FR-14)   (secondary)
/vehicle/vehicles              Manage vehicles (FR-1)               (secondary)
```
Add/edit forms are full pages on mobile (back arrow, sticky Save), not modals — keeps keyboard + back-gesture behaviour predictable. Exception: quick “Update odometer” and confirmations use Sheet/Dialog.

### 2.2 Navigation (mobile bottom bar — 5 slots, 375 px ⇒ ~75 px each)
The 7 required sections do not fit as 7 tabs at 375 px (≈53 px, labels <10 px, mis-taps). Decision: **4 destinations + centred Add + More**.

| Slot | Label | Target | Notes |
|---|---|---|---|
| 1 | Home | `/vehicle` | Dashboard |
| 2 | Tires | `/vehicle/tires` | |
| 3 | **＋ Log** (raised FAB-style, like Money's “Add”) | `/vehicle/log/new` | Primary action = **Log maintenance**; the single most frequent task (SM-2) |
| 4 | History | `/vehicle/history` | |
| 5 | More | opens **More sheet** | Lists: Maintenance log, Parts, Expenses, Issues, Service intervals, Vehicles. Shows a small dot on the icon if open Issues > 0 |

- “Log” as a *section* (list of entries) lives at `/vehicle/log`, reached from More, from Dashboard “Last maintenance” card (“See all”), and as the list shown behind the Add flow. The Add button goes straight to the form.
- Desktop sidebar lists all 7 + secondary, flat: Dashboard · Log · Tires · Parts · Expenses · Issues · History · (divider) Intervals · Vehicles. Plus a “＋ Log maintenance” primary button on top.
- Active state: `text-primary font-semibold` (mobile), filled pill (desktop). `aria-current="page"` on active link. More is active when pathname is one of its children.
- Header inside app content (not platform header): page title `h1` (text-xl font-semibold) + optional vehicle chip (see §8) + page-level primary action at right (desktop only; mobile uses the bottom bar/sticky footers).
- Back: top-left chevron on detail/form pages → parent list (never browser-history-dependent after save: save returns to the originating screen).

## 3. Status Visual Language (Maintenance Status)

Four states, **never colour alone** — each has icon + text label + colour. Applied identically to: Dashboard status banner, interval rows, History item badges (where relevant), Tires rotation line.

| State | Label | Icon | Light (bg / text / border) | Dark | Meaning |
|---|---|---|---|---|---|
| OK | `OK` | circle-check | emerald-50 / emerald-800 / emerald-200 | emerald-950/40 / emerald-300 / emerald-800 | Within interval |
| Due soon | `Due soon` | clock | amber-50 / amber-900 / amber-300 | amber-950/40 / amber-300 / amber-700 | Within 10 % of interval or 30 days (FR-15) |
| Overdue | `Overdue` | triangle-alert | red-50 / red-800 / red-300 | red-950/40 / red-300 / red-800 (use `--destructive` family) | Past due km **or** date |
| No record | `No record` | circle-dashed | muted / muted-foreground / **dashed** border | same | Never done; explicitly *not* Overdue |

- Contrast: text on tinted bg ≥ 4.5:1 (use the 800/900 shades in light, 300 in dark). Verify when implementing; adjust shade, keep semantics.
- Sorting everywhere status is listed: **Overdue → Due soon → No record → OK** (worst first), ties by nearest due.
- **Overall status** = worst of enabled intervals with a record; No record never raises overall to Overdue. If *all* enabled intervals are No record, overall = `No record`. Overall banner copy: “All good” / “1 due soon” / “2 overdue · 1 due soon” / “No service history yet”.
- Each status row also states **why** in plain words, because status is derived: `Due in 650 km · or Jan 12` / `Overdue by 1,200 km` / `Last done Jun 3, 2026 at 52,100 km`. Whichever-comes-first: show the *binding* constraint first (the one that trips first), the other in `text-muted-foreground`.
- Issue status chips use a separate neutral-ish set so they don't read as maintenance status: Open (red-outline), Diagnosing (amber-outline), Resolved (emerald-outline, muted fill). Icon + label always.

## 4. Dashboard (`/vehicle`) — layout at 375 px (single column, vertical order)

1. **Vehicle header card** — name `2022 Kia Carnival` (h1), subline `plate · VIN ending …1234` (VIN truncated, hidden if empty). Vehicle switcher chip only when ≥2 active vehicles (§8). Overflow ⋯ → Edit vehicle, Archive.
2. **Odometer card (hero)** — `61,350 km` in `text-4xl font-semibold tabular-nums`, caption “Odometer · updated Dec 1”. Button **Update** (≥44 px) opens Sheet: single numeric field (prefilled, selected), Save. Lower value ⇒ confirm (§6.1b).
3. **Status banner** — overall status per §3 (full-width, tinted). Whole banner is a link to `/vehicle/intervals`-backed **“Maintenance status”** list (inline expansion below, not a new page): rows sorted worst-first.
4. **Maintenance status list** (this *is* FR-4 “last maintenance per Service Type + status”) — one row per enabled interval: `[status badge] Oil & filter` / why-line (§3) / right: last done `Jun 3 · 52,100 km`. Show top 4 rows (worst first) + “Show all (12)” toggle; Overdue/Due soon rows are always shown even if >4. Row tap → `/vehicle/log?type=…` filtered. Footer link “Edit intervals”.
5. **Tires card** — active set name + season icon, `Accumulated 12,430 km`, last tread `6.5 mm` (if any), `Last rotation: 4,120 km ago` or `Rotation: No record`. Tap → set detail. No active set → “No tires installed” + “Install a set”.
6. **Open issues card** — `2 open issues` (count; badge) + titles of up to 2; tap → `/vehicle/issues?status=open`. Zero → `No open issues` (muted, check icon, still tappable).
7. **Spend card** — `2026 spend  $1,248.60` + tiny category split (text list, no chart in Phase 1; optional single stacked bar using `--chart-*` with text legend). Tap → `/vehicle/expenses`.
8. **Recent activity** — last 3 History items, “See all” → History.

Desktop (≥`lg`): 2-column grid — left (odometer, status list, recent), right (tires, issues, spend). Same order in DOM so reading/tab order is unchanged on mobile.

Skeleton: card-shaped placeholders (`animate-pulse`) for each section; no spinner-only screens.

## 5. Voice and Tone
Plain, short, factual, no exclamation marks, no blame. Verbs on buttons (“Save entry”, “Install on vehicle”). Dates/km always visible, never “recently”. Errors say what to do: “Enter a date that isn't in the future.” Success = a toast `Saved · Oil change at 61,350 km` (role=status, 4 s, with Undo? **no** — Phase 1 has delete via detail). Units always shown (`km`, `mm`, `$`).

## 6. Forms & Flows

### Common form rules
- Inputs 16 px text (prevents iOS zoom), min height 44 px, labels above fields (never placeholder-only), optional fields marked “(optional)” instead of asterisks on required.
- Sticky footer bar (above bottom nav; nav hidden on form routes to give keyboard room): `Cancel` (ghost) + primary `Save …` (full width on mobile). Enter in a single-line field moves to next field; Save is also triggered by keyboard “Done/Go” on last field.
- Validation inline on blur + on submit; first error gets focus and an `aria-live="polite"` summary at top when ≥2 errors. Server errors keep all entered data.
- Dates: native `<input type="date">` (max = today where FR-5 forbids future). Default today.
- Segmented “chips” (radio-group semantic, `role="radiogroup"`, arrow keys) for ≤6 option choices; native `<select>` for longer lists.
- Dirty-form guard on back: confirm “Discard changes?”.

### 6.1 Maintenance entry (UJ-1; FR-5) — target < 60 s, ≤ 4 touches for the common case

Route `/vehicle/log/new` (optional `?service=oil` preselects, used by status rows' “Log this”).

Layout, top to bottom:
1. **What was done — one-tap service grid.** Flat grid (2 cols at 375 px, chips ≥44 px) grouped under small type headings. Tapping a chip sets **Type + Subtype** at once; selected chip is filled with check icon. Chips ordered with the 3 most-recently-used on a “Recent” row first.
   | Type | Subtypes (chips) |
   |---|---|
   | Oil change | Oil & filter |
   | Brakes | Pads / rotors · Other brake work |
   | Fluids | Brake fluid · Transmission fluid · Coolant · Other fluid |
   | Inspection | General inspection · Brake inspection · Battery check |
   | Repair | Repair |
   | Other | Cabin air filter · Engine air filter · Wiper blades · Spark plugs · Other |
   (Tire rotation is **not** here — it has its own form in Tires; this avoids two records for one event.) [ASSUMPTION: subtype list resolves PRD OQ-2; each interval maps to one or more subtype keys, e.g. Brakes → Pads/rotors also satisfies Brake inspection — Architecture to confirm.]
2. **Odometer (km)** — prefilled with current, shown with caption “Current: 61,200 km”; field auto-selected on focus so typing replaces. Show **delta hint** live: `+150 km since last reading`.
3. **Date** — defaults today.
4. **Cost (CAD) (optional)** — decimal keypad, `$` adornment.
5. **Who** — 2 chips: `DIY` (default) / `Shop`; choosing Shop reveals Vendor text field (optional; remembers recent vendors via `<datalist>`).
6. **Notes (optional)** — 2-row textarea, expands.
7. Footer: **Save entry**.

Fast path: tap chip → edit odometer (1 field) → Save. Cost/notes untouched are fine. Nothing else is required (SM-C1: do not push completeness).

Required: service chip, date, odometer. Cost ≥ 0. Future date → inline error “Date can't be in the future.”

**6.1b Odometer regression confirm** (UJ-1 edge case; FR-3/FR-5)
- Triggered on Save when odometer < Vehicle's current odometer. Inline amber helper appears on blur already (“Lower than current 61,200 km”), and a **Dialog** (centred, focus trapped, Esc = Fix value) appears on Save:
  - Title: “Odometer lower than current?”
  - Body: “You entered 16,350 km. This vehicle is at 61,200 km.”
  - Buttons: **Fix value** (primary, default focus, returns to field) · **Save as past entry** (secondary; record keeps 16,350, vehicle odometer unchanged).
- Dashboard **Update odometer** variant: Title “Lower the odometer?” Body “Current is 61,200 km. Set it to 16,350 km?” Buttons **Keep 61,200 km** (primary, default) · **Set to 16,350 km** (destructive-outline; corrects the vehicle value). [ASSUMPTION: dashboard update is a correction and may lower; record-level lower values are back-dated entries and never lower the current odometer.]
- Equal or higher: no prompt; a higher value silently raises current odometer and the toast says so (“Odometer now 61,350 km”).

Edit/delete: `/vehicle/log/[id]` is the same form + `Delete` (destructive, bottom, Dialog confirm: “Delete this entry? Its $78.40 expense is removed too.”).

### 6.2 Tires (UJ-2; FR-7–12)

**Tires screen** (`/vehicle/tires`): top **Active set** card (name, season icon+label, size, `Installed Oct 12 at 49,800 km`, accumulated km, last tread, rotation line, buttons `Remove`, `Record rotation`, `Add tread reading`) then **Stored sets** list (each: name, season, size, accumulated km, `Not installed`, primary **Install on vehicle**), then collapsed “Archived sets”. Then “Recent rotations” (3) + “See all” (rotations list). Empty → §9.

**Tire set form** (`/tires/new`, edit): Name (e.g. “Winter 2024”, suggested from season+year), Season chips (Summer / Winter / All-season), Brand, Model, Size (free text, hint `235/60R18`), Purchase date (optional). Archive in edit (Dialog; blocked with message if currently installed: “Remove it from the vehicle first.”).

**Install flow — the swap** (FR-8; one screen, one confirm)
1. From a stored set tap **Install on vehicle** → Sheet (mobile) / dialog: fields **Date** (today) and **Odometer** (current, prefilled).
2. If another set is installed, the sheet shows a **swap summary** above the fields, not a second prompt:
   ```
   Swap tires
   Summer 2023  ──►  removed  (accumulated 18,240 km)
   Winter 2024  ──►  installed
   Both at: [Dec 4, 2026]  [61,350 km]
   ```
   Single primary button **Swap tires** (non-swap: **Install**). Removal uses the same date/odometer (PRD FR-8); user may edit them once for both.
3. Optional collapsible “Add tread reading for Winter 2024” (mm field) — closed by default.
4. Save → returns to Tires; toast `Winter 2024 installed · Summer 2023 removed`. Two History items are created (removal, install). Odometer regression rules per 6.1b apply (lower than a set's own install odometer ⇒ blocking error “Can't be lower than the install odometer (49,800 km)” rather than confirm).
5. **Remove only** (no replacement): Active card → **Remove** → Sheet with date + odometer, confirm button “Remove tires”; leaves vehicle with no active set (dashboard shows “No tires installed”).

**Tread reading** (FR-10): Sheet with `Tread depth (mm)` decimal 0–20, date. Set detail shows list newest first with change chip `▼ 0.8 mm vs. Oct 12` (decrease neutral text, not red; low-tread advisory: ≤3.0 mm shows amber `Low tread` text+icon — informational only, no alerts). [ASSUMPTION: 3.0 mm advisory].

**Rotation** (FR-11; `/tires/rotation/new`): Tire set (defaults to installed; read-only line if only one choice), Date, Odometer (prefilled; 6.1b rules), Pattern chips (Front-to-back · Cross · Other), Location (free text + recent suggestions: “Home”, …), Notes. Save → toast. No tire-position map (per PRD non-goal).

**Set detail** (`/tires/[setId]`): header (name, size, season, status), totals (Accumulated km), **Installations** list (`Oct 12, 2026 · 49,800 km → Now` / `→ Apr 20, 2026 · 55,100 km`, per-install km), **Tread** list + Add, **Rotations** list.

### 6.3 Service intervals (FR-13/14; `/vehicle/intervals`, via More or dashboard “Edit intervals”)
- List of the 12 seeded intervals, each row: name, `8,000 km / 6 mo`, enable switch (`role="switch"`, labelled by name). Disabled rows are muted, sorted last, excluded from status.
- Row tap → Sheet **Edit interval**: `Every [8,000] km` and `Every [6] months` (each optional; at least one required; helper “Whichever comes first.”), **Reset to default** (text button; shown only when changed; restores seeded value, no confirm) , Save.
- Footer: **Add interval** (name free text/subtype pick, km/months) for custom items. Custom items match records via subtype “Other” + name? [ASSUMPTION: custom intervals select one existing subtype to match against.]
- Preview line in the sheet: “Next due after last service: 61,350 + 8,000 = 69,350 km or Jun 4, 2027”.
- Intro text states: “Used only to show status on the dashboard. Rose Vehicle doesn't send reminders.”

### 6.4 Parts + replacement chain (FR-16–18; `/vehicle/parts`)
- **List:** segmented filter `Installed | Replaced | All` (default Installed) + category select; row: category icon, `Brand Model`, part no. (mono, muted), `Installed Mar 3, 2025 · 38,000 km`; replaced rows show `Replaced · lasted 22,500 km`.
- **Part form:** Category (select w/ common: Battery, Brakes, Filter, Tire hardware, Lighting, Wipers, Belts, Fluids, Other), Brand, Model (opt), Part number (opt), Install date, Install odometer, Cost (opt), Link to maintenance entry (opt select of recent entries on/near same date), Notes. Cost non-zero → Expense auto-created (helper text “Counted in Expenses”).
- **Part detail:** fields + **Replacement chain** vertical stepper, oldest → newest, current part highlighted (`aria-current`), each node: brand/model, install date/km, `lasted 22,500 km` (last node: `22,500 km so far`). Buttons: Edit, **Replace this part**.
- **Replace flow:** opens the Part form for the *new* part (category + brand prefilled from old, install date/odometer default today/current) with a banner “Replaces: Brand Model (installed …)”; on save the old part becomes Replaced at the new part's date/odometer.

### 6.5 Expenses (FR-19/20; `/vehicle/expenses`)
- Top: **Year switcher** (‹ 2026 ›, plus “All time” chip). Total `$1,248.60` + **category breakdown** list (Maintenance, Parts, Repair, Tools, Other: amount + % ; text list with optional proportional bar, ≥3:1 non-text contrast).
- List below newest first: row `date · vendor/description · category chip · amount`. Rows derived from maintenance/parts show a small link chip (“from Oil change”) and are **not editable here** — tap opens the source record (prevents double entry). Standalone rows are editable.
- **Add expense** (`/expenses/new`, secondary button in header on mobile = ＋ icon button with `aria-label`): Category chips (Tools / Other / Repair / Parts / Maintenance), Amount, Date, Vendor (opt), Notes (opt). Helper under category Maintenance/Parts: “Costs on Maintenance and Parts are added automatically — use this for purchases not tied to a record.” [ASSUMPTION: still allowed.]
- Year equals dashboard YTD for current year (FR-20).

### 6.6 Issues + DTC chips (UJ-3; FR-21–23)
- **List** `/vehicle/issues`: status segmented filter `Open | Diagnosing | Resolved | All` (default: Open+Diagnosing shown as “Active”; Resolved still reachable and remain visible). Row: title, status chip, date noticed · odometer, DTC mini-chips (max 3 + “+2”), linked-repair icon if resolved.
- **Issue form:** Title, Symptoms (textarea), Date noticed (today), Odometer (prefilled), Status chips (Open default / Diagnosing / Resolved), **DTC input**, Troubleshooting notes.
- **DTC chip input:** single text field with `Add` button (and Enter/comma/space commits). Auto-uppercase while typing, `maxLength` 5, `autocapitalize="characters"`, `spellcheck=false`, mono font. Valid pattern `[PBCU][0-9A-F]{4}`; valid ⇒ becomes a removable chip (`P0301 ✕`, ✕ is a 44 px target, `aria-label="Remove P0301"`); invalid ⇒ inline error “Use one letter (P, B, C, U) and four hex digits, e.g. P0301.” and nothing is added. Duplicate ⇒ ignore with “P0301 already added.” Optional description: tapping a chip opens a one-line Sheet to add “Cylinder 1 misfire”; chips with description show it below on detail.
- **Issue detail** `/issues/[id]`: header (title, status), key facts, Symptoms, DTC chips (+descriptions), **Troubleshooting notes** (append-friendly: “Add note” adds a dated line so several days of notes stay ordered; also editable as plain text) , **Resolution** block.
- **Resolve flow:** Status → Resolved reveals required `Resolution` text + `Resolved on` date (today) + `Linked fix (optional)` — a picker listing recent Maintenance Entries and Parts, with “＋ Log the repair” shortcut that opens the maintenance form and returns with the new entry preselected. Linked record page shows “Resolved issue: Rattle at low speed” chip (FR-23).

### 6.7 Vehicles (FR-1/2; `/vehicle/vehicles`, via More)
List of active vehicles (+ “Archived” disclosure). Form: Make, Model, Year (required), Starting odometer (required), Plate, VIN (opt, 17 chars hint, mono). Archive via Dialog (“History stays viewable.”). New vehicle seeds the 12 default intervals silently, then lands on its Dashboard with a toast.

## 7. History (FR-24/25; `/vehicle/history`)

- **Header row:** search field (`type=search`, full width, 44 px, clear ✕, `aria-label="Search history"`, debounced 250 ms) + **Filters** button with active-count badge (opens Sheet on mobile / popover on desktop).
- **Filter sheet (AND-combined):** Record type chips multi-select (Maintenance · Rotation · Tire swap · Part · Issue), Date range (From / To), Odometer range (Min / Max km). Footer: **Clear all** (text) + **Show N results** (primary; N updates live). Active filters also appear as removable chips under the search field (`Maintenance ✕  2026 ✕  P0301 ✕`) so the user sees why the list is short; “Clear filters” returns the full list.
- **Timeline:** newest first, grouped by month sticky subheaders (`December 2026`). Item card: left type icon in tinted circle (+ visually hidden type text), title/one-line summary (`Oil change — Oil & filter · DIY`), meta `Dec 4, 2026 · 61,350 km · $78.40`, chevron. Tire swap shows `Winter 2024 installed · Summer 2023 removed`. Issue shows status chip. Tap → source record (edit page / detail). Items without odometer omit it (no placeholder dash).
- **Search matches** notes, titles, symptoms, DTCs, brands, part numbers; matched fragment is highlighted with `<mark>` (not colour-only: bold + background). “P0301” returns the Issue.
- Paging: “Load more” button after 50 items (no infinite scroll — preserves position and is screen-reader friendly).
- Result count `12 results` in an `aria-live="polite"` region.
- **No results:** “No history matches ‘xyz’.” + **Clear filters** button.

## 8. One vehicle vs. multi-vehicle
- **Exactly one active vehicle:** no selector anywhere; the vehicle name appears as plain heading text on Dashboard (not a control). “Vehicles” in More still allows adding one. All routes operate on that vehicle implicitly.
- **≥2 active vehicles:** a **vehicle chip** (`🚗 2022 Carnival ▾`, ≥44 px) shows at the top of every Vehicle page under the title; opens a Sheet/listbox of vehicles (`role="listbox"`, current `aria-selected`) + “Manage vehicles”. Selection persists per device (localStorage, FR-2) and defaults to last-used, else first. Switching keeps the user on the same section. Changing vehicle is announced via the page `h1`/live region (“Showing 2019 Civic”).
- **Zero active vehicles** (first run or all archived): full-screen empty state → “Add your first vehicle”.
- Archived vehicles: not selectable; History reachable from Vehicles → Archived → view History read-only.

## 9. State Patterns

**Empty states** (icon, one-line explanation, one primary action; never blank):
| Screen | Copy | Action |
|---|---|---|
| No vehicle | “Add your car to start tracking.” | **Add vehicle** |
| Dashboard, no maintenance | Status banner “No service history yet”; status rows all `No record` | **Log maintenance** |
| Log list | “No maintenance logged yet.” | **Log maintenance** |
| Tires, none | “No tire sets yet. Add the set that's on your car, then your stored ones.” | **Add tire set** |
| Tires, set but none installed | “No tires installed” | **Install a set** |
| Tread / Rotation | “No tread readings yet.” / “No rotations yet.” (set card: `No record`) | Add reading / Record rotation |
| Parts | “No parts recorded.” | **Add part** |
| Expenses | “No expenses for 2026.” (total `$0.00`) | **Add expense** |
| Issues | “No issues. Nice and quiet.” [tone: light, only here] | **Report issue** |
| History | “Your timeline fills up as you log work.” | **Log maintenance** |
| Intervals | (never empty — seeded); if all disabled: “All intervals are off — status is hidden.” | Enable |

**Loading:** skeleton blocks; buttons show inline spinner + disabled + `aria-busy` while saving (no double-submit).
**Error:** page-level error card with “Try again”; form-level inline errors; destructive actions always confirm via Dialog naming the item.
**Offline:** not supported in Phase 1; failed save keeps form values and shows “Couldn't save — check your connection.”
**Success:** toast `role="status"`, 4 s, anchored above bottom nav.

## 10. Interaction Primitives
- **Sheet (mobile)** slides from bottom, max 85 vh, drag handle + visible Close button, focus trapped, Esc/overlay closes, returns focus to trigger; ≥`sm` → centred Dialog `max-w-md`.
- **Confirm Dialog:** `role="alertdialog"`, safest action default-focused, destructive uses `--destructive`.
- **Toast** stack: max 1 visible.
- **Row tap targets:** whole row is the link; secondary actions in an overflow ⋯ (44 px) menu.
- **Swipe:** none required (no gesture-only actions).
- Pull-to-refresh: not needed; data revalidated after server actions.
- Motion: ≤200 ms ease-out for sheets/toasts; respect `prefers-reduced-motion` (no slide, fade only).

## 11. Accessibility Floor (WCAG 2.2 AA, 375 px)
- **Reflow:** every screen usable at 375 px and at 320 px/200 % zoom with **no horizontal scroll** (FR-4); tables become stacked cards. Long names/VIN wrap or truncate with `title`+full value available on detail.
- **Targets:** ≥44×44 px for chips, nav items, icon buttons (WCAG min 24 px, we exceed); ≥8 px spacing between adjacent targets (esp. bottom nav and DTC ✕).
- **Contrast:** text ≥4.5:1, UI/graphics ≥3:1 in light and dark, including all four status styles and disabled/muted text.
- **Colour independence:** status/season/issue state always has icon + text (§3).
- **Forms:** programmatic `<label>`, `aria-describedby` for hints/errors, `aria-invalid`, correct `inputmode`/`autocomplete` (`off` for odometer), error summary focus; required fields announced.
- **Keyboard & SR:** full keyboard operability; visible 2 px focus ring (use existing ring token) never clipped by sticky bars (add `scroll-padding-bottom` ≈ footer height); logical DOM = visual order; landmarks `header`, `nav aria-label="Vehicle"`, `main`; one `h1` per page; bottom nav and sidebar share the same `nav` label (only one visible at a time via `hidden`/`sm:hidden` — not `display` tricks that leave both in the a11y tree).
- **Live regions:** toasts, result counts, DTC add/remove (“P0301 added”), swap success.
- **Dialogs:** focus trap + restore, Esc closes, labelled by title.
- **Text scaling:** layout survives 200 % OS font size; no fixed-height text containers; `rem` units.
- **Motion/Time:** no auto-advancing content; toasts ≥4 s and pausable on hover/focus.
- **Safe areas:** `safe-bottom` on bottom nav and sticky footers; `viewport-fit=cover` already assumed by Money.

## 12. Key Flows (named protagonist — Lukas; mirrors PRD UJ ids)

**UJ-1 Oil change from the driveway.** Lukas opens Vehicle: banner **Due soon**, “Oil & filter · Due in 650 km”. Taps ＋ Log → taps **Oil & filter** chip → odometer shows 61,200, he types 61,350 (hint `+150 km`) → types 78.40 → **Save entry** (4 touches, <60 s). *Climax:* Dashboard odometer reads 61,350 km and Oil & filter flips to **OK · Last done today at 61,350 km**. Resolution: toast + top item in History. *Edge:* typo 16,350 ⇒ Dialog “Odometer lower than current?”, **Fix value** is default.

**UJ-2 Winter swap.** Tires → Winter 2024 → **Install on vehicle** → sheet shows swap summary (Summer 2023 out, Winter 2024 in, same date/km) → optional tread 8.0 mm → **Swap tires**. *Climax:* Dashboard Tires card shows Winter 2024 with accumulated km; Summer 2023 card shows its final km. Both swaps in History.

**UJ-3 Rattle at low speed.** Issues → ＋ Report issue: title “Rattle at low speed”, symptoms, DTC input `p0301` → chip **P0301** → Save (Open). Days later: adds dated notes, sets Diagnosing; finds loose heat shield → Resolve → resolution text → “＋ Log the repair” → maintenance entry (Repair) → returns with it linked → Save. *Climax:* Issue detail shows symptoms, P0301, notes and the linked repair together. Resolution: months later History search “P0301” returns it.

## 13. Out of Scope / Guardrails
- **No reminders/notifications anywhere** — no bell, no “remind me”, no notification settings; copy on intervals explicitly says status-only.
- Phase 2 (attachments/photos, mileage reports, charts/statistics, parts inventory/shopping list, export/backup) are not designed here; leave no placeholder buttons or “coming soon” items.
- No per-tire UI, no imperial/multi-currency toggles.

## 14. Assumptions / Open Items for Architecture & Stories
1. Subtype list and interval↔subtype mapping (§6.1) — Winston to finalise; one subtype may satisfy several intervals.
2. Record-level lower odometer = back-dated entry (does not lower vehicle odometer); dashboard update may lower after confirm (§6.1b).
3. Bottom nav = Home · Tires · ＋Log · History · More (not 7 tabs) due to 375 px.
4. Launcher tile colour amber→orange; Money-style (not doodle) visuals.
5. Low-tread advisory ≤3.0 mm informational only; Phase 1 only (no alert).
6. Custom intervals pick an existing subtype to match.
7. No mocks rendered; build from this spec. Recommend a quick Dashboard + Log-form visual review at first implementation story (1.5 / 2.2).
