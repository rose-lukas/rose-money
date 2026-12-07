# Project Context — RoseHome (finance)

Rules for AI agents working in this repo. Keep changes consistent with these; deeper detail lives in `docs/` and `_bmad-output/planning-artifacts/`.

## What this is

A mobile-first platform of household apps ("Rose"), shared by one household account. Apps today: **Money** (budget/expenses), **Freezer**, **Vehicle** (Rose Vehicle Phase 1). Apps are registered in `src/lib/apps/registry.tsx` and live under `src/app/(rose)/<app>/`.

## Stack

- Next.js **16.2.9** App Router, React 19, TypeScript 5, Turbopack. `await` `cookies()`, `params`, `searchParams`.
- Supabase (Auth, Postgres with RLS, Storage). Clients in `src/lib/supabase/` (`server`, `client`, `admin`, `middleware`).
- Tailwind v4 + shadcn/ui (`src/components/ui`), lucide-react, Recharts.
- Vitest 5 (tests only for the pure vehicle core). Node 22.x (`engines`); Vitest wants ≥ 22.12.
- Vercel hosting; push to `main` deploys.

## Commands

The shell may not find Node. Always prefix with the Homebrew path:

```bash
export PATH=/opt/homebrew/bin:$PATH
npm test          # vitest run — src/lib/vehicle/**/*.test.ts (14 files, 336 tests at last run)
npm run lint      # eslint, includes the vehicle purity rules
npm run build     # next build (also type-checks)
npm run dev
```

`npm test`, `npm run lint` and `npm run build` must all pass before a story is done.

## Vehicle code layout (`src/lib/vehicle`)

Three layers. Respect the boundary; ESLint enforces it (`eslint.config.mjs`).

1. **Pure core** — `src/lib/vehicle/*.ts` (catalog, service-status, intervals, tires, parts, spend, issues, history, odometer, dates, format, selection, validation, types). No imports of Supabase, `next/*`, `react`, `@/components/*`, `@/lib/account`, `@/lib/format`, or `./db/*`. No `new Date()` / `Date.now()`: pass `today: string` in. Colocated `*.test.ts`; import `describe/it/expect` explicitly. Any figure shown in more than one place comes from one exported function here.
2. **DB adapters** — `src/lib/vehicle/db/` (`queries.ts`, `mappers.ts`, `intervals.ts`, `clock.ts`). The only place that touches Supabase, the clock or `cookies()`. Row → DTO conversion only in `mappers.ts` (coerce `NUMERIC` with `Number()`). Pages and components get camelCase DTOs, never raw rows.
3. **App** — `src/app/(rose)/vehicle/**` (pages, one `actions.ts` per route folder) and `src/components/vehicle/**`. Server components load data; `"use client"` only for interactive forms, sheets and filters.

New logic goes in the pure core with a test first; the action/page just wires it.

## Server actions (mutation protocol)

`"use server"` → `getUserAccountId()` → parse and validate with `validation.ts` (no schema library) → core decisions (`evaluateOdometer`, catalog) → one write, or one RPC when several rows must change together → `revalidatePath("/vehicle", "layout")`. Return `{ success: true, … } | { error, fieldErrors? } | { needsConfirm: "odometer_regression", currentKm }`. Throw only when unauthenticated. Reject future dates with `isFuture(date, today)`. The forms send a hidden `vehicle_id`; actions never read the selected-vehicle cookie (`rose_vehicle`) for authorization.

## Migrations

- Files in `supabase/migrations/NNN_*.sql`, next is `012`. Applied **manually in the Supabase SQL Editor**, dev first, then prod. No runner, no tracking table.
- Forward-only, re-runnable (`IF NOT EXISTS`, `CREATE OR REPLACE`), commented `DOWN` block at the end, reference only earlier files.
- Postgres ≥ 15 features are in use (`security_invoker` views, `ON DELETE SET NULL (col)`).
- See `docs/vehicle-data-model.md` ("Adding a migration") for the checklist.

## Tenancy and RLS

Every `vehicle_*` table has `account_id` and the single copy-identical policy (`account_id IN (SELECT user_account_ids())`). Children use composite FKs `(vehicle_id, account_id)`; referenced parents have `UNIQUE (id, vehicle_id)`. Views are `security_invoker = true`; RPCs are `SECURITY INVOKER` with `search_path = public`, `EXECUTE` revoked from `anon`. Never add `SECURITY DEFINER`. Table names are `vehicle_*` because Money owns `expenses`.

## Odometer: two-trigger pattern

Each reading column gets `trg_<table>_<col>_ins` (AFTER INSERT) and `trg_<table>_<col>_upd` (AFTER UPDATE OF col, `WHEN NEW IS DISTINCT FROM OLD`), both calling `vehicle_bump_odometer('<col>')`. Postgres forbids `OLD` in an INSERT trigger's `WHEN`, hence two. The vehicle odometer only goes up via records (`GREATEST`); deletes never lower it. The regression confirmation lives in the action (`evaluateOdometer`), not in SQL. Only the dashboard `setOdometer` can lower it, after a confirm.

## Money and dates

- **CAD** (`*_cad NUMERIC(10,2)`) and **km** (`*_km INT`). No unit or currency columns. Format with `formatKm`, `formatCalendarDate` (`src/lib/vehicle/format.ts`) and `formatCurrency` (`src/lib/format.ts`).
- Dates are `YYYY-MM-DD` strings (`*_on`), never `Date`. "Today" is **America/Toronto** via `getTodayToronto()` (`db/clock.ts`). Do not pass bare ISO dates to `formatDate` in `src/lib/format.ts` (it shifts the day).
- Costs live on their source row (maintenance, part, standalone expense). Totals only come from `vehicle_spend_totals()` / `vehicle_expense_ledger`. Never copy a cost into another table and never sum money in TypeScript.
- `service_key` and part categories are validated in TypeScript (`catalog.ts`, `parts.ts`), not DB CHECKs. Default service intervals are the TS constant `DEFAULT_SERVICE_INTERVALS`, seeded by the app with `ON CONFLICT DO NOTHING`.

## Product rules

- **No reminders, notifications, emails or pushes** (dropped from scope). Maintenance status is computed at read time from interval + last done + current odometer + today. Never schedule anything.
- Phase 2 (attachments, reports, export/backup) is **not built**: no backup/export, no un-archive, no part delete, History shows no cost.
- Keep it phone-first (375 px, no horizontal scroll) with 44 px touch targets.

## Conventions

Files `kebab-case`; DTOs `camelCase`; columns `snake_case` with unit suffix; catalog keys `snake_case`. One `actions.ts` per route folder. Use `getUserAccountId()` for writes; RLS is the real authorization. No new env vars or dependencies without a reason.

## Docs

`docs/vehicle-user-guide.md` (owner guide), `docs/vehicle-data-model.md` (schema, rules, limitations). Planning artifacts (PRD, architecture, UX, epics) are in `_bmad-output/planning-artifacts/`. When behaviour changes, update those docs in the same change.
