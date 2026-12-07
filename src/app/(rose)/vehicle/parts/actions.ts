"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { vehicleWriteError } from "@/lib/vehicle/archive";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getMaintenanceById,
  getPartById,
  getVehicleById,
} from "@/lib/vehicle/db/queries";
import { evaluateEntryOdometer, evaluateOdometer } from "@/lib/vehicle/odometer";
import { checkPartInstallBounds, partRpcErrorMessage } from "@/lib/vehicle/parts";
import type { ActionResult, FieldErrors, Vehicle } from "@/lib/vehicle/types";
import { validatePart, type PartDetails } from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

const SAVE_FAILED = "Couldn't save the part. Check your connection and try again.";
const INVALID = "Fix the highlighted fields.";

/** An active (non-archived) vehicle of the current account, or null. */
async function loadActiveVehicle(vehicleId: string): Promise<Vehicle | null> {
  if (!UUID_RE.test(vehicleId)) return null;
  const vehicle = await getVehicleById(vehicleId);
  return vehicle && !vehicle.archivedAt ? vehicle : null;
}

/** Shared FormData -> validated part (AD-12 step 2). `today` is Toronto, computed here. */
function parsePart(formData: FormData) {
  return validatePart(
    {
      category: text(formData, "category"),
      brand: text(formData, "brand"),
      model: text(formData, "model"),
      partNumber: text(formData, "part_number"),
      installedOn: text(formData, "installed_on"),
      odometer: text(formData, "odometer"),
      cost: text(formData, "cost"),
      vendor: text(formData, "vendor"),
      notes: text(formData, "notes"),
      maintenanceEntryId: text(formData, "maintenance_entry_id"),
    },
    { today: getTodayToronto() }
  );
}

/** A linked Maintenance Entry must belong to the same vehicle (RLS + composite FK also enforce it). */
async function checkEntryLink(v: PartDetails, vehicleId: string): Promise<FieldErrors | null> {
  if (!v.maintenanceEntryId) return null;
  const entry = await getMaintenanceById(v.maintenanceEntryId);
  if (!entry || entry.vehicleId !== vehicleId) {
    return { maintenance_entry_id: "That entry wasn't found. Pick another or leave it blank." };
  }
  return null;
}

/**
 * FR-16: add a Part. Fields: vehicle_id, category, brand, model, part_number,
 * installed_on, odometer (optional), cost (optional), vendor, notes,
 * maintenance_entry_id (optional), confirm_regression ("1" after the user
 * accepted a lower reading). The cost stays on this row; the ledger view
 * counts it (AD-9). The vehicle odometer is raised by the DB trigger (AD-4).
 */
export async function createPart(
  formData: FormData
): Promise<ActionResult<{ partId: string }>> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = parsePart(formData);
  if (!parsed.ok) return { error: INVALID, fieldErrors: parsed.errors };
  const v = parsed.value;

  const linkError = await checkEntryLink(v, vehicle.id);
  if (linkError) return { error: INVALID, fieldErrors: linkError };

  if (v.installedOdometerKm !== null) {
    const decision = evaluateEntryOdometer(
      vehicle.currentOdometerKm,
      v.installedOdometerKm,
      v.installedOn,
      getTodayToronto()
    );
    if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_parts")
    .insert({
      account_id: accountId,
      vehicle_id: vehicle.id,
      category: v.category,
      brand: v.brand,
      model: v.model,
      part_number: v.partNumber,
      installed_on: v.installedOn,
      installed_odometer_km: v.installedOdometerKm,
      cost_cad: v.costCad,
      vendor: v.vendor,
      notes: v.notes,
      maintenance_entry_id: v.maintenanceEntryId,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createPart failed:", error?.message);
    return { error: SAVE_FAILED };
  }

  revalidateVehicle();
  return { success: true, partId: data.id };
}

/**
 * FR-16: edit a Part. Same fields as create plus part_id. Status and the
 * replacement fields are never written here (only the replace RPC changes
 * them). The regression guard only runs when the reading itself changed. The
 * install date/odometer must stay consistent with the chain; when this part
 * replaced another, the database trigger moves the old part's replaced
 * date/odometer along with it.
 */
export async function updatePart(
  formData: FormData
): Promise<ActionResult<{ partId: string }>> {
  const accountId = await getUserAccountId();

  const partId = text(formData, "part_id");
  if (!UUID_RE.test(partId)) return { error: "Part not found." };

  const existing = await getPartById(partId);
  if (!existing || text(formData, "vehicle_id") !== existing.vehicleId) {
    return { error: "Part not found. It may have been removed." };
  }

  const parsed = parsePart(formData);
  if (!parsed.ok) return { error: INVALID, fieldErrors: parsed.errors };
  const v = parsed.value;

  const linkError = await checkEntryLink(v, existing.vehicleId);
  if (linkError) return { error: INVALID, fieldErrors: linkError };

  const predecessor = existing.replacesPartId ? await getPartById(existing.replacesPartId) : null;
  const bounds = checkPartInstallBounds(
    { installedOn: v.installedOn, installedOdometerKm: v.installedOdometerKm },
    {
      predecessor,
      replacedOn: existing.replacedOn,
      replacedOdometerKm: existing.replacedOdometerKm,
    }
  );
  if (!bounds.ok) return { error: bounds.error, fieldErrors: { [bounds.field]: bounds.error } };

  const vehicle = await getVehicleById(existing.vehicleId);
  const blocked = vehicleWriteError(vehicle);
  if (blocked || !vehicle) return blocked ?? { error: "Vehicle not found." };

  if (v.installedOdometerKm !== null && v.installedOdometerKm !== existing.installedOdometerKm) {
    const decision = evaluateEntryOdometer(
      vehicle.currentOdometerKm,
      v.installedOdometerKm,
      v.installedOn,
      getTodayToronto()
    );
    if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_parts")
    .update({
      category: v.category,
      brand: v.brand,
      model: v.model,
      part_number: v.partNumber,
      installed_on: v.installedOn,
      installed_odometer_km: v.installedOdometerKm,
      cost_cad: v.costCad,
      vendor: v.vendor,
      notes: v.notes,
      maintenance_entry_id: v.maintenanceEntryId,
    })
    .eq("id", existing.id)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updatePart failed:", error.message);
    return { error: SAVE_FAILED };
  }
  if (!data || data.length === 0) return { error: "Part not found. It may have been removed." };

  revalidateVehicle();
  return { success: true, partId: existing.id };
}

/**
 * FR-17 / AD-8: replace a part atomically via the `vehicle_replace_part` RPC
 * (new part inserted, old part marked replaced with the new part's date and
 * odometer, in one transaction; each part can be replaced once). Fields:
 * old_part_id, then the new part's fields as in create, plus
 * confirm_regression. The vehicle id is derived from the old part, never from
 * the client. The odometer is raised by the DB trigger, not here (AD-4).
 */
export async function replacePart(
  formData: FormData
): Promise<ActionResult<{ partId: string }>> {
  await getUserAccountId();

  const oldPart = await getPartById(text(formData, "old_part_id"));
  if (!oldPart) return { error: partRpcErrorMessage("PART_NOT_FOUND") ?? "Part not found." };
  if (oldPart.status === "replaced") {
    return { error: partRpcErrorMessage("PART_ALREADY_REPLACED") ?? "Already replaced." };
  }

  const vehicle = await loadActiveVehicle(oldPart.vehicleId);
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = parsePart(formData);
  if (!parsed.ok) return { error: INVALID, fieldErrors: parsed.errors };
  const v = parsed.value;

  const linkError = await checkEntryLink(v, vehicle.id);
  if (linkError) return { error: INVALID, fieldErrors: linkError };

  const bounds = checkPartInstallBounds(
    { installedOn: v.installedOn, installedOdometerKm: v.installedOdometerKm },
    { predecessor: oldPart, replacedOn: null, replacedOdometerKm: null }
  );
  if (!bounds.ok) return { error: bounds.error, fieldErrors: { [bounds.field]: bounds.error } };

  if (v.installedOdometerKm !== null) {
    const decision = evaluateOdometer(vehicle.currentOdometerKm, v.installedOdometerKm);
    if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vehicle_replace_part", {
    p_old_id: oldPart.id,
    p_category: v.category,
    p_brand: v.brand,
    p_model: v.model,
    p_part_number: v.partNumber,
    p_installed_on: v.installedOn,
    p_installed_odometer_km: v.installedOdometerKm,
    p_cost_cad: v.costCad,
    p_vendor: v.vendor,
    p_notes: v.notes,
    p_maintenance_entry_id: v.maintenanceEntryId,
  });
  if (error || !data) {
    const friendly = partRpcErrorMessage(error?.message);
    if (!friendly) console.error("replacePart failed:", error?.message);
    return { error: friendly ?? SAVE_FAILED };
  }

  revalidateVehicle();
  return { success: true, partId: String(data) };
}
