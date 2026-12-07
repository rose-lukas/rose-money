# Rose Vehicle — User Guide

Rose Vehicle is the household's logbook for the car: what the odometer says, what was done and when, which tires are on, what's coming up, and what it all cost.

- **Money is CAD, distance is km, dates are Toronto dates.** Dates are plain calendar days. A date can't be in the future.
- **Built for a phone.** Everything works at 375 px wide. On a desktop the bottom bar becomes a sidebar.
- **One car today, more allowed.** You can track several vehicles. The switcher appears only when you have two or more.
- **There are no reminders.** Nothing is emailed, pushed or scheduled. The dashboard shows a status when you open it (see [Service intervals](#service-intervals-and-what-status-means)).

Open it from the Rose home screen → **Vehicle**.

## Finding your way around

| Where | What |
| --- | --- |
| Bottom bar **Home** | Dashboard: odometer, status, last done, tires, open issues, spend this year |
| Bottom bar **Tires** | Tire sets, install / swap, tread, rotations |
| Bottom bar **＋ Log** (centre) | Log a maintenance entry |
| Bottom bar **History** | Everything, searchable |
| Bottom bar **More** | Maintenance log, Parts, Expenses, Issues, Service intervals, Vehicles |

## Adding a vehicle

1. **More → Vehicles → Add vehicle** (or **Add your first vehicle** on an empty dashboard).
2. Enter make, model, year and the **odometer right now**. Plate and VIN are optional.
   - Year: 1900 up to next year. VIN: up to 17 letters and digits. Plate is stored in capitals.
3. Save. The new vehicle becomes the selected one and gets a set of default service intervals.

To change details later, tap **Edit** on the dashboard or in **More → Vehicles**. The odometer is not on that form; change it from the dashboard.

**Several vehicles:** tap the vehicle chip at the top of the dashboard to switch. Your choice is remembered on this device only, so a phone and a laptop can have different vehicles selected.

**Archiving** (**More → Vehicles → Archive**) hides a vehicle from every screen. Its data is kept, but the app **cannot un-archive it and cannot show its records**. The Archived list only shows name, plate, odometer and the archive date. Archive only when you are really done with the vehicle.

## The odometer

The dashboard's odometer card is the vehicle's current reading.

- **Set it directly:** tap the card → **Update odometer** → enter the new reading.
- **It also rises by itself.** Any record you save with a higher reading (maintenance, rotation, tire install/remove, part, issue) lifts the odometer to match. Deleting a record never lowers it.
- **Logging past work (back-dated entries)?** Pick the real date and enter the reading from that day. If the date is **before today**, a reading lower than the current odometer is normal: it saves with no prompt, shows "Back-dated entry. Your current odometer (X km) won't change.", and never lowers the vehicle's odometer. This applies to maintenance, rotations, parts and issues.
- **Lower reading dated today?** An entry dated today claims to be current, so a lower reading looks like a typo: you get "Odometer lower than current?" with **Save as past entry** or **Fix value**. Saving anyway keeps the record but does **not** lower the vehicle's odometer. Only **Update odometer** on the dashboard can lower it (it asks "Lower the odometer?" first).
- Tire install/remove and **Replace part** keep their stricter rules (the reading can't go below the one on the set or part being replaced) and still ask before saving a lower reading.
- If the odometer changed on another device while you were editing, the update stops and shows the new value so you can review it.

Type readings as `61350` or `61,350`. Whole kilometres only; `61,35` is rejected rather than guessed.

## Logging maintenance

1. Tap **＋ Log**.
2. Under **What was done**, tap the service(s). They're grouped as Oil change, Brakes, Fluids, Inspection, Repair, Other. Tap a chip again to deselect it. You must pick at least one (up to 8).
3. Check **Odometer** (prefilled with the current value) and **Date** (prefilled with today).
4. Optional: **Cost (CAD)**, **Who did it** (DIY or Shop, plus vendor for a shop), **Notes**.
5. Save.

### Logging several services at once

Did brake pads and rotors in the same visit? Select both chips (a counter shows how many are selected) and save once. You get **one entry per service** (so each service's "last done", intervals and History stay accurate), all sharing the same date, odometer, DIY/shop, vendor and notes. The confirmation reads like "Saved 2 entries · Brake pads, Brake rotors at 61,350 km".

When more than one service is selected, **Cost** becomes **Total cost**: enter the total for the whole visit **once**. It is stored on the first selected service's entry only (the others show no cost), so Expenses never double-count it. Editing an entry later is always one service at a time. To change the cost split, edit the entries individually.

A link such as `/vehicle/log/new?service=brake_pads` (or `?services=brake_pads,brake_rotors`) opens the form with those services already selected.

Open an entry from **More → Maintenance log** to edit or delete it. Deleting an entry also removes its cost from Expenses. Parts and issues that pointed at it simply lose the link; they are not deleted.

Leave cost blank (or 0) for "no cost". The cost you enter here is already counted in Expenses; don't enter it again as an expense.

Tire rotations are not logged here. Use **Tires → Record rotation**.

## Tires

Tires are tracked per **set** (not per tire). A set is labelled by brand and model, with season (Summer, Winter, All-season), size and an optional purchase date.

**Add a set:** Tires → **Add tire set**.

**Put a set on / swap:**
1. Tires → find the stored set → **Install on vehicle**.
2. Enter the date and the odometer.
3. If another set is on the car, the sheet shows a swap summary. **Swap tires** takes the old set off at the same date and odometer and puts the new one on, in one step.

Only one set can be on the car at a time. **Remove** takes the current set off without replacing it. A removal or swap can't be dated or read earlier than the install it closes.

**Accumulated km** per set is worked out from its installs (a set that has been on several times adds them up; a set currently on uses the current odometer). It is never typed in.

**Tread depth:** open the set → **Add tread reading**. Millimetres, one decimal, 0 to 30. Readings under 3.0 mm show a "Low tread" note. It is information only, not an alert.

**Rotation:** Tires → **Record rotation**: date, odometer, pattern (front to back, cross, side to side, other), the set (defaults to the one on the car), optional location and notes. The Tires screen shows km since the last rotation. Rotations can't be edited or deleted in the app once saved.

**Archive a set** when you've thrown it out. A set that's on the car must be removed first. Its history stays.

> Tire sets have no cost field. If you bought tires, add a standalone expense (see [Expenses](#expenses-and-totals)).

## Service intervals and what status means

**More → Service intervals** holds the "every X km / Y months" rules the dashboard uses.

New vehicles get these defaults. Edit them to suit the van, not the manual.

| Service | Every | Service | Every |
| --- | --- | --- | --- |
| Oil & filter | 8,000 km / 6 mo | Coolant | 120,000 km / 60 mo |
| Tire rotation | 8,000 km / 6 mo | General inspection | 20,000 km / 12 mo |
| Brake inspection | 16,000 km / 12 mo | Cabin air filter | 20,000 km / 12 mo |
| Brake fluid | 60,000 km / 36 mo | Engine air filter | 40,000 km / 24 mo |
| Transmission fluid | 100,000 km / 60 mo | Spark plugs | 100,000 km / 72 mo |
| Battery check | 24 mo only | Wiper blades | 12 mo only |

**How status is worked out** (each time you open the dashboard, from the latest matching record):

- **Next due** = last done + the km interval, and/or last done + the months interval. With both, **whichever comes first** counts.
- **Overdue**: past the due km or date.
- **Due soon**: not overdue yet, but within 10% of the km interval or within 30 days.
- **OK**: further away than that.
- **No record**: you've never logged it. This is not treated as overdue, and the banner ignores it. Before you've logged anything the banner reads "No service history yet".

The banner shows the worst status ("2 overdue · 1 due soon", or "All good"). Tap a row to go to the matching log or tires screen.

Details worth knowing:
- Brake pads and brake rotors jobs also count as a brake inspection.
- Tire rotation status comes from your rotation records.
- Status uses the **current odometer**, so keep it up to date.
- You can set km only, months only, or both (at least one). Switch an interval off to hide it from status without losing its values; **Add interval** adds a service you don't track yet; **Reset to default** restores the shipped numbers.

## Parts and replacing

**More → Parts → Add part.** Category (Battery, Brakes, Filter, Tire hardware, Lighting, Wipers, Belts, Fluids, Other), brand and install date are required. Model, part number, odometer, cost, vendor, notes, and a link to the maintenance entry it was fitted in are optional.

**Replace a part:** open it → **Replace part**, enter the new part. The old one is marked *Replaced* at the new part's date and odometer, and the two are linked as a chain, so each part shows how long it lasted ("so far" while it's still on). Editing the new part's install date or odometer updates the old part's replaced date to match.

Each part can be replaced once. Filter the list by category and by Installed / Replaced. **Parts cannot be deleted.** If you added one by mistake, edit it.

## Expenses and totals

**More → Expenses** lists everything that cost money, newest first, from three places:

1. maintenance entries with a cost above 0,
2. parts with a cost above 0 (counted on the install date),
3. standalone expenses you add here (**Add expense**: Tools, Maintenance, Parts, Repair or Other; amount above 0).

Each cost lives where you entered it. Tap a maintenance or part row to edit it at the source; only standalone rows are edited on this screen. Nothing is counted twice.

Totals by category come from the database, so the dashboard's "this year" card and the Expenses page always agree. Use the year switcher (or **All time**) at the top. A maintenance entry of type Repair counts under Repair; other maintenance counts under Maintenance; part costs count under Parts.

## Issues and trouble codes

**More → Issues → Report issue.** Title and date noticed are required; add symptoms, the odometer, notes, and any **trouble codes**.

- A code is one letter P, B, C or U plus four hex digits, e.g. `P0301`. Lower-case is accepted. Add a short description if you like. Up to 30 codes per issue.
- **Status:** Open → Diagnosing → Resolved. Use **Add note** on an issue to append a dated line to the troubleshooting notes.
- **Resolve:** write what fixed it, the date, and optionally link the repair (a maintenance entry or a part). **＋ Log the repair** takes you to log it and brings you back with it selected.
- **Re-open issue** clears the resolution. The list shows **Active** (Open + Diagnosing) by default; switch to Resolved or All to find old ones.

Open issues show on the dashboard.

## History: search and filters

**History** is one timeline of maintenance, rotations, tire installs and removals, parts installed and issues, grouped by month, newest first. Tap an item to open it. Tire events open the tire set.

- **Search** looks in notes, vendors, titles, symptoms, resolutions, brands, models, part numbers, sizes and trouble codes. Search `P0301` to find every issue with that code. Matches are highlighted.
- **Filters** (button next to search): record type (Maintenance, Rotation, Tire swap, Part, Issue), date range, odometer range. Everything combines with AND. The sheet shows a live result count and **Clear all**.
- Active filters appear as chips you can tap to remove.
- 50 items per page; **Load more** adds the next 50.

History does not show cost (see Expenses), tread readings or standalone expenses.

## Walkthroughs

### UJ-1 — Log an oil change from the driveway

1. Open **Vehicle**. The dashboard shows the odometer (say 61,200 km) and "Oil & filter — Due soon".
2. Tap **＋ Log** → **What was done: Oil & filter**.
3. Odometer is prefilled; change it to 61,350. Enter cost `78.40`, who did it: DIY, notes "5W-30, OEM filter". Save.
4. The dashboard now reads 61,350 km, oil is last done today at 61,350 km and its status is OK. The entry is at the top of History.
5. *Typo check:* if you had typed 16,350 with today's date, you'd get "Odometer lower than current?" and could cancel and fix it. (With a past date, it would save as a back-dated entry instead.)

### UJ-2 — Swap to winter tires

1. **Tires** → the stored **Winter** set → **Install on vehicle**.
2. Enter today's date and the odometer. The swap summary shows the Summer set coming off at the same date and odometer. Tap **Swap tires**.
3. Optional: **Add tread reading** for the winter set.
4. The dashboard shows the Winter set on with its accumulated km. The Summer set keeps its final total. Both events are in History as tire swaps.

### UJ-3 — Chase down a recurring noise

1. **More → Issues → Report issue**: title "Rattle at low speed", symptoms, add code `P0301`, status Diagnosing. Save.
2. Over the next days open the issue → **Add note** each time you learn something.
3. When you find a loose heat shield, open the issue → **Resolve**. Use **＋ Log the repair** to log it (its cost goes to Expenses). You come back to Resolve with the new entry already chosen as **Linked fix**; write the resolution and save.
4. The issue now shows symptoms, codes, notes and the linked repair together. Next time the light comes on, search History for `P0301`.

## Tips

- Log it while you're standing next to the car. The odometer is prefilled and the date is today.
- Update the odometer now and then; status is only as current as the odometer.
- Edit an old entry's notes freely; the odometer warning only appears when you change the reading itself.
- Use DIY for your own work: a DIY entry has no vendor.
- A back-dated entry (a job from last spring) is fine: use the real date and the reading from that day. If that reading is lower than now, it simply saves: no prompt, and the vehicle odometer stays put. The date field says "Logging past work? Pick the date it was done."
- Set the interval to "months only" for things that age rather than wear (wipers, battery).

## Limits to know about

- **No backup or export** in the app until Phase 2. Your data lives in your Supabase project; keep your own copy using Supabase's tools, and check what backups your Supabase plan includes.
- **No un-archive** for vehicles. **No delete** for parts, tire sets, tread readings, rotations and vehicles (archive instead where offered).
- **No reminders.** Look at the dashboard.
- **Saving an issue with trouble codes is two steps** behind the scenes. If you see a save error, check the issue and its codes before retrying.
- No photos or documents yet.
