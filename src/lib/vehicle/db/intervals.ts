import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { missingDefaultIntervals } from "../intervals";
import type { ServiceInterval } from "../types";
import { INTERVAL_COLUMNS, toInterval, type IntervalRow } from "./mappers";

/**
 * Service intervals (FR-13/14). The defaults come from the TS constant via the
 * pure `missingDefaultIntervals()`; the database seeds nothing (AD-5).
 */

/**
 * Inserts the default intervals a vehicle has no row for, with
 * `ON CONFLICT (vehicle_id, service_key) DO NOTHING`: idempotent, safe under
 * concurrent callers, never overwrites an edit. `existingKeys` only trims the
 * payload; pass nothing for a new vehicle. Returns false on a database error
 * (callers treat seeding as best effort: the next page load retries).
 */
export async function seedDefaultIntervals(
  vehicleId: string,
  accountId: string,
  existingKeys: readonly string[] = []
): Promise<boolean> {
  const missing = missingDefaultIntervals(existingKeys);
  if (missing.length === 0) return true;

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_service_intervals").upsert(
    missing.map((d) => ({
      account_id: accountId,
      vehicle_id: vehicleId,
      service_key: d.serviceKey,
      interval_km: d.intervalKm,
      interval_months: d.intervalMonths,
    })),
    { onConflict: "vehicle_id,service_key", ignoreDuplicates: true }
  );
  if (error) {
    console.error("seedDefaultIntervals failed:", error.message);
    return false;
  }
  return true;
}

/** Every interval row of a vehicle (enabled or not). Order is applied by the pure core. */
export async function listIntervals(vehicleId: string): Promise<ServiceInterval[]> {
  const supabase = await createClient();
  const accountId = await getUserAccountId();
  const { data, error } = await supabase
    .from("vehicle_service_intervals")
    .select(INTERVAL_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(`Couldn't load service intervals: ${error.message}`);
  return ((data ?? []) as unknown as IntervalRow[]).map(toInterval);
}

/**
 * The vehicle's intervals, lazily seeding any missing defaults first (covers
 * vehicles created before migration 009, e.g. the existing Carnival, and a
 * failed seed at creation). Used by the dashboard and the intervals page.
 */
export async function loadIntervals(vehicleId: string): Promise<ServiceInterval[]> {
  const existing = await listIntervals(vehicleId);
  const keys = existing.map((interval) => interval.serviceKey);
  if (missingDefaultIntervals(keys).length === 0) return existing;

  const accountId = await getUserAccountId();
  const seeded = await seedDefaultIntervals(vehicleId, accountId, keys);
  return seeded ? listIntervals(vehicleId) : existing;
}
