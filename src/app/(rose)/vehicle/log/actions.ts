"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { vehicleWriteError } from "@/lib/vehicle/archive";
import { guardVehicleWritable } from "@/lib/vehicle/db/guards";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getMaintenanceById, getVehicleById } from "@/lib/vehicle/db/queries";
import { evaluateEntryOdometer } from "@/lib/vehicle/odometer";
import type { ActionResult } from "@/lib/vehicle/types";
import { validateMaintenanceEntry, type MaintenanceDetails } from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

type ActionFailure = Exclude<ActionResult, { success: true }>;

type Parsed =
  | { ok: true; value: MaintenanceDetails; confirmed: boolean }
  | { ok: false; result: ActionFailure };

/** Shared FormData -> validated entry (AD-12 step 2). `today` is Toronto, computed here. */
function parseEntry(formData: FormData): Parsed {
  const parsed = validateMaintenanceEntry(
    {
      serviceKey: text(formData, "service_key"),
      performedOn: text(formData, "performed_on"),
      odometer: text(formData, "odometer"),
      cost: text(formData, "cost"),
      who: text(formData, "who"),
      vendor: text(formData, "vendor"),
      notes: text(formData, "notes"),
    },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) {
    return {
      ok: false,
      result: { error: "Fix the highlighted fields.", fieldErrors: parsed.errors },
    };
  }
  return { ok: true, value: parsed.value, confirmed: text(formData, "confirm_regression") === "1" };
}

function toColumns(v: MaintenanceDetails) {
  return {
    service_type: v.serviceType,
    service_key: v.serviceKey,
    performed_on: v.performedOn,
    odometer_km: v.odometerKm,
    cost_cad: v.costCad,
    vendor: v.vendor,
    is_diy: v.isDiy,
    notes: v.notes,
  };
}

const SAVE_FAILED = "Couldn't save the entry. Check your connection and try again.";

/**
 * FR-5: log a Maintenance Entry.
 * Fields: vehicle_id, service_key, performed_on, odometer, cost, who ("diy" |
 * "shop"), vendor, notes, confirm_regression ("1" after the user accepted a
 * lower reading). The type is derived from service_key by the catalog. The
 * vehicle's current odometer is raised by the DB trigger, never here (AD-4).
 */
export async function createMaintenance(
  formData: FormData
): Promise<ActionResult<{ entryId: string; currentKm: number }>> {
  const accountId = await getUserAccountId();

  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  const parsed = parseEntry(formData);
  if (!parsed.ok) return parsed.result;
  const v = parsed.value;

  const vehicle = await getVehicleById(vehicleId);
  if (!vehicle || vehicle.archivedAt) return { error: "Vehicle not found, or it is archived." };

  const decision = evaluateEntryOdometer(
    vehicle.currentOdometerKm,
    v.odometerKm,
    v.performedOn,
    getTodayToronto()
  );
  if (decision.kind === "regression" && !parsed.confirmed) {
    return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_maintenance")
    .insert({ account_id: accountId, vehicle_id: vehicleId, ...toColumns(v) })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createMaintenance failed:", error?.message);
    return { error: SAVE_FAILED };
  }

  revalidateVehicle();
  return {
    success: true,
    entryId: data.id,
    currentKm: Math.max(vehicle.currentOdometerKm, v.odometerKm),
  };
}

/**
 * FR-5 / AD-4: edit a Maintenance Entry. Same fields as create plus entry_id.
 * The regression guard only runs when the reading itself changed, so fixing a
 * note on an old back-dated entry never prompts. The trigger only re-raises the
 * vehicle odometer when odometer_km changed; a lower reading never lowers it.
 */
export async function updateMaintenance(
  formData: FormData
): Promise<ActionResult<{ entryId: string; currentKm: number }>> {
  const accountId = await getUserAccountId();

  const entryId = text(formData, "entry_id");
  if (!UUID_RE.test(entryId)) return { error: "Entry not found." };

  const parsed = parseEntry(formData);
  if (!parsed.ok) return parsed.result;
  const v = parsed.value;

  const existing = await getMaintenanceById(entryId);
  if (!existing) return { error: "Entry not found. It may have been deleted." };
  if (text(formData, "vehicle_id") !== existing.vehicleId) return { error: "Entry not found." };

  const vehicle = await getVehicleById(existing.vehicleId);
  const blocked = vehicleWriteError(vehicle);
  if (blocked || !vehicle) return blocked ?? { error: "Vehicle not found." };

  if (v.odometerKm !== existing.odometerKm) {
    const decision = evaluateEntryOdometer(
    vehicle.currentOdometerKm,
    v.odometerKm,
    v.performedOn,
    getTodayToronto()
  );
    if (decision.kind === "regression" && !parsed.confirmed) {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_maintenance")
    .update(toColumns(v))
    .eq("id", entryId)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updateMaintenance failed:", error.message);
    return { error: SAVE_FAILED };
  }
  if (!data || data.length === 0) return { error: "Entry not found. It may have been deleted." };

  revalidateVehicle();
  return {
    success: true,
    entryId,
    currentKm: Math.max(vehicle.currentOdometerKm, v.odometerKm),
  };
}

/** FR-5: delete a Maintenance Entry. Fields: entry_id, vehicle_id. Never lowers the odometer. */
export async function deleteMaintenance(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const entryId = text(formData, "entry_id");
  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(entryId) || !UUID_RE.test(vehicleId)) return { error: "Entry not found." };
  const blocked = await guardVehicleWritable(vehicleId);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_maintenance")
    .delete()
    .eq("id", entryId)
    .eq("vehicle_id", vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("deleteMaintenance failed:", error.message);
    return { error: "Couldn't delete the entry. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Entry not found. It may already be deleted." };

  revalidateVehicle();
  return { success: true };
}
