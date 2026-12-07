"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { getVehicleById } from "@/lib/vehicle/db/queries";
import { getDefaultInterval } from "@/lib/vehicle/intervals";
import type { ActionResult, Vehicle } from "@/lib/vehicle/types";
import { validateInterval, validateNewInterval } from "@/lib/vehicle/validation";

/**
 * Service-interval mutations (FR-14, AD-12). Intervals only drive the status
 * shown on the dashboard; nothing here schedules or sends anything.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONNECTION = "Check your connection and try again.";
const UNIQUE_VIOLATION = "23505";

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

/** An active (non-archived) vehicle of the current account, or null. */
async function loadActiveVehicle(vehicleId: string): Promise<Vehicle | null> {
  if (!UUID_RE.test(vehicleId)) return null;
  const vehicle = await getVehicleById(vehicleId);
  return vehicle && !vehicle.archivedAt ? vehicle : null;
}

const NO_VEHICLE = "Vehicle not found, or it is archived.";
const NO_INTERVAL = "Interval not found. Reload and try again.";

/**
 * Edit an interval's km and/or months. Fields: vehicle_id, service_key,
 * interval_km, interval_months (blank = that dimension off; at least one).
 */
export async function updateInterval(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: NO_VEHICLE };
  const serviceKey = text(formData, "service_key");
  if (!serviceKey) return { error: NO_INTERVAL };

  const parsed = validateInterval({
    km: text(formData, "interval_km"),
    months: text(formData, "interval_months"),
  });
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_service_intervals")
    .update({
      interval_km: parsed.value.intervalKm,
      interval_months: parsed.value.intervalMonths,
    })
    .eq("vehicle_id", vehicle.id)
    .eq("service_key", serviceKey)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updateInterval failed:", error.message);
    return { error: `Couldn't save the interval. ${CONNECTION}` };
  }
  if (!data || data.length === 0) return { error: NO_INTERVAL };

  revalidateVehicle();
  return { success: true };
}

/** Turn an interval on or off. Off = skipped by status; the row and its values are kept. */
export async function setIntervalEnabled(
  vehicleId: string,
  serviceKey: string,
  enabled: boolean
): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(vehicleId);
  if (!vehicle) return { error: NO_VEHICLE };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_service_intervals")
    .update({ enabled })
    .eq("vehicle_id", vehicle.id)
    .eq("service_key", serviceKey)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("setIntervalEnabled failed:", error.message);
    return { error: `Couldn't update the interval. ${CONNECTION}` };
  }
  if (!data || data.length === 0) return { error: NO_INTERVAL };

  revalidateVehicle();
  return { success: true };
}

/**
 * Add an interval for a catalog service that has no row yet. Fields:
 * vehicle_id, service_key, interval_km, interval_months.
 */
export async function addInterval(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: NO_VEHICLE };

  const parsed = validateNewInterval({
    serviceKey: text(formData, "service_key"),
    km: text(formData, "interval_km"),
    months: text(formData, "interval_months"),
  });
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_service_intervals").insert({
    account_id: accountId,
    vehicle_id: vehicle.id,
    service_key: v.serviceKey,
    interval_km: v.intervalKm,
    interval_months: v.intervalMonths,
  });
  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return {
        error: "That service already has an interval.",
        fieldErrors: { service_key: "That service already has an interval." },
      };
    }
    console.error("addInterval failed:", error.message);
    return { error: `Couldn't add the interval. ${CONNECTION}` };
  }

  revalidateVehicle();
  return { success: true };
}

/**
 * Restore an interval's km/months to the shipped default (upsert from the TS
 * constant). Also recreates the row if it is missing. `enabled` is left as it
 * is on an existing row. Keys without a default can't be reset.
 */
export async function resetIntervalToDefault(
  vehicleId: string,
  serviceKey: string
): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(vehicleId);
  if (!vehicle) return { error: NO_VEHICLE };
  const def = getDefaultInterval(serviceKey);
  if (!def) return { error: "This service has no default interval." };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_service_intervals").upsert(
    {
      account_id: accountId,
      vehicle_id: vehicle.id,
      service_key: def.serviceKey,
      interval_km: def.intervalKm,
      interval_months: def.intervalMonths,
    },
    { onConflict: "vehicle_id,service_key" }
  );
  if (error) {
    console.error("resetIntervalToDefault failed:", error.message);
    return { error: `Couldn't reset the interval. ${CONNECTION}` };
  }

  revalidateVehicle();
  return { success: true };
}
