# Addendum: Rose Vehicle

Downstream-relevant detail that does not belong in the PRD narrative.

## Default Service Intervals (seed values, editable)

Approximate typical Kia Canada values for a 2022 Carnival (3.5L V6). Not verified against the owner's manual; accuracy is explicitly not required. Whichever comes first.

| Service | km | Months |
|---|---|---|
| Engine oil & filter | 8,000 | 6 |
| Tire rotation | 8,000 | 6 |
| Brake inspection | 16,000 | 12 |
| Cabin air filter | 20,000 | 12 |
| General inspection | 20,000 | 12 |
| Wiper blades | — | 12 |
| Engine air filter | 40,000 | 24 |
| Brake fluid | 60,000 | 36 |
| Transmission fluid | 100,000 | 60 |
| Coolant | 120,000 | 60 |
| Spark plugs | 100,000 | 72 |
| Battery check | — | 24 |

## Technical hints (for architecture)

- Follow the Freezer app pattern: routes under `src/app/(rose)/vehicle/`, server actions in `actions.ts`, entry in `src/lib/apps/registry.tsx`, Supabase migration `006_vehicle.sql` with RLS on `account_id IN (SELECT user_account_ids())`.
- Pure domain logic (status calculation, Accumulated km, odometer rules) in `src/lib/vehicle/`, unit-testable; project has no test runner yet.
- History as a SQL view vs. app-level merge is an architecture decision.
- Phase 2 attachments should reuse the Supabase Storage approach of the `freezer-items` bucket.
