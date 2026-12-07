"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { guardVehicleWritable } from "@/lib/vehicle/db/guards";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getActiveSet,
  getOpenInstallation,
  listInstallations,
  getTireSetById,
  getVehicleById,
} from "@/lib/vehicle/db/queries";
import { evaluateEntryOdometer, evaluateOdometer } from "@/lib/vehicle/odometer";
import {
  checkAgainstOpenInstallation,
  checkInstallOverlap,
  tireRpcErrorMessage,
} from "@/lib/vehicle/tires";
import type { ActionResult, Vehicle } from "@/lib/vehicle/types";
import {
  validateRotation,
  validateTireMount,
  validateTireSet,
  validateTreadReading,
} from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

const CONNECTION = "Check your connection and try again.";

/** An active (non-archived) vehicle of the current account, or null. */
async function loadActiveVehicle(vehicleId: string): Promise<Vehicle | null> {
  if (!UUID_RE.test(vehicleId)) return null;
  const vehicle = await getVehicleById(vehicleId);
  return vehicle && !vehicle.archivedAt ? vehicle : null;
}

/**
 * FR-7: add a tire set. Fields: vehicle_id, season, brand, model, size,
 * purchased_on. Sets are never hard-deleted; they are archived.
 */
export async function createTireSet(
  formData: FormData
): Promise<ActionResult<{ setId: string }>> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = validateTireSet(
    {
      season: text(formData, "season"),
      brand: text(formData, "brand"),
      model: text(formData, "model"),
      size: text(formData, "size"),
      purchasedOn: text(formData, "purchased_on"),
    },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_tire_sets")
    .insert({
      account_id: accountId,
      vehicle_id: vehicle.id,
      season: v.season,
      brand: v.brand,
      model: v.model,
      size: v.size,
      purchased_on: v.purchasedOn,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createTireSet failed:", error?.message);
    return { error: `Couldn't save the tire set. ${CONNECTION}` };
  }

  revalidateVehicle();
  return { success: true, setId: data.id };
}

/** FR-7: edit a tire set. Same fields as create plus set_id. */
export async function updateTireSet(
  formData: FormData
): Promise<ActionResult<{ setId: string }>> {
  const accountId = await getUserAccountId();

  const existing = await getTireSetById(text(formData, "set_id"));
  if (!existing || text(formData, "vehicle_id") !== existing.vehicleId) {
    return { error: "Tire set not found." };
  }
  const blocked = await guardVehicleWritable(existing.vehicleId);
  if (blocked) return blocked;

  const parsed = validateTireSet(
    {
      season: text(formData, "season"),
      brand: text(formData, "brand"),
      model: text(formData, "model"),
      size: text(formData, "size"),
      purchasedOn: text(formData, "purchased_on"),
    },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_tire_sets")
    .update({
      season: v.season,
      brand: v.brand,
      model: v.model,
      size: v.size,
      purchased_on: v.purchasedOn,
    })
    .eq("id", existing.id)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updateTireSet failed:", error.message);
    return { error: `Couldn't save the tire set. ${CONNECTION}` };
  }
  if (!data || data.length === 0) return { error: "Tire set not found." };

  revalidateVehicle();
  return { success: true, setId: existing.id };
}

/**
 * FR-7: archive a tire set (history survives). Fields: set_id, vehicle_id.
 * A set that is on the vehicle can't be archived (UX §6.2).
 */
export async function archiveTireSet(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const existing = await getTireSetById(text(formData, "set_id"));
  if (!existing || text(formData, "vehicle_id") !== existing.vehicleId) {
    return { error: "Tire set not found." };
  }
  if (existing.archivedAt) return { error: "That tire set is already archived." };
  const blocked = await guardVehicleWritable(existing.vehicleId);
  if (blocked) return blocked;

  const open = await getOpenInstallation(existing.vehicleId);
  if (open && open.tireSetId === existing.id) {
    return { error: "Remove it from the vehicle first." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_tire_sets")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", existing.id)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .select("id");
  if (error) {
    console.error("archiveTireSet failed:", error.message);
    return { error: `Couldn't archive the tire set. ${CONNECTION}` };
  }
  if (!data || data.length === 0) return { error: "That tire set is already archived." };

  revalidateVehicle();
  return { success: true };
}

/**
 * FR-8 / AD-7: install a set, or swap it for the one on the car, atomically via
 * the `vehicle_install_tire_set` RPC. Fields: tire_set_id, performed_on,
 * odometer, remove_current ("1" when the sheet showed a swap summary),
 * confirm_regression ("1" after the user accepted a lower reading).
 * The vehicle id is derived from the set, never from the client. The odometer
 * is raised by the DB trigger, not here (AD-4).
 */
export async function installTireSet(
  formData: FormData
): Promise<ActionResult<{ installationId: string; swapped: boolean }>> {
  await getUserAccountId();

  const set = await getTireSetById(text(formData, "tire_set_id"));
  if (!set) return { error: "Tire set not found." };
  if (set.archivedAt) {
    return { error: tireRpcErrorMessage("TIRE_SET_ARCHIVED") ?? "That tire set is archived." };
  }

  const vehicle = await loadActiveVehicle(set.vehicleId);
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = validateTireMount(
    { performedOn: text(formData, "performed_on"), odometer: text(formData, "odometer") },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const removeCurrent = text(formData, "remove_current") === "1";
  const open = await getOpenInstallation(vehicle.id);
  if (open && open.tireSetId === set.id) {
    return { error: tireRpcErrorMessage("TIRE_ALREADY_ON") ?? "That set is already installed." };
  }
  if (open && !removeCurrent) {
    return { error: tireRpcErrorMessage("TIRE_OTHER_ON") ?? "Another set is installed." };
  }
  if (open) {
    const check = checkAgainstOpenInstallation(open, {
      on: v.performedOn,
      odometerKm: v.odometerKm,
    });
    if (!check.ok) return { error: check.error, fieldErrors: { [check.field]: check.error } };
  }

  // An installation can't start before an earlier one ended (RPC: TIRE_OVERLAP).
  // The open installation is excluded: this swap closes it at the same values.
  const overlap = checkInstallOverlap(await listInstallations(vehicle.id), open?.id ?? null, {
    on: v.performedOn,
    odometerKm: v.odometerKm,
  });
  if (!overlap.ok) {
    return { error: overlap.error, fieldErrors: { [overlap.field]: overlap.error } };
  }

  const decision = evaluateOdometer(vehicle.currentOdometerKm, v.odometerKm);
  if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
    return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vehicle_install_tire_set", {
    p_tire_set_id: set.id,
    p_on: v.performedOn,
    p_odometer_km: v.odometerKm,
    p_remove_current: removeCurrent,
  });
  if (error || !data) {
    const friendly = tireRpcErrorMessage(error?.message);
    if (!friendly) console.error("installTireSet failed:", error?.message);
    return { error: friendly ?? `Couldn't install the tire set. ${CONNECTION}` };
  }

  revalidateVehicle();
  return { success: true, installationId: String(data), swapped: open !== null };
}

/**
 * FR-8: remove the installed set without replacing it. Fields: tire_set_id,
 * performed_on, odometer, confirm_regression. Closes the open installation
 * with a plain update (AD-7); the trigger raises the vehicle odometer.
 */
export async function removeTireSet(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const set = await getTireSetById(text(formData, "tire_set_id"));
  if (!set) return { error: "Tire set not found." };

  const vehicle = await loadActiveVehicle(set.vehicleId);
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = validateTireMount(
    { performedOn: text(formData, "performed_on"), odometer: text(formData, "odometer") },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const open = await getOpenInstallation(vehicle.id);
  if (!open || open.tireSetId !== set.id) {
    return { error: "That set is no longer on the vehicle. Reload the page." };
  }

  const check = checkAgainstOpenInstallation(open, {
    on: v.performedOn,
    odometerKm: v.odometerKm,
  });
  if (!check.ok) return { error: check.error, fieldErrors: { [check.field]: check.error } };

  const decision = evaluateOdometer(vehicle.currentOdometerKm, v.odometerKm);
  if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
    return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_tire_installations")
    .update({ removed_on: v.performedOn, removed_odometer_km: v.odometerKm })
    .eq("id", open.id)
    .eq("vehicle_id", vehicle.id)
    .eq("account_id", accountId)
    .is("removed_on", null)
    .select("id");
  if (error) {
    console.error("removeTireSet failed:", error.message);
    return { error: `Couldn't remove the tire set. ${CONNECTION}` };
  }
  if (!data || data.length === 0) {
    return { error: "That set is no longer on the vehicle. Reload the page." };
  }

  revalidateVehicle();
  return { success: true };
}

/** FR-10: add a tread reading to a set. Fields: tire_set_id, measured_on, depth_mm. */
export async function addTreadReading(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const set = await getTireSetById(text(formData, "tire_set_id"));
  if (!set) return { error: "Tire set not found." };
  const blocked = await guardVehicleWritable(set.vehicleId);
  if (blocked) return blocked;

  const parsed = validateTreadReading(
    { depth: text(formData, "depth_mm"), measuredOn: text(formData, "measured_on") },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };

  const supabase = await createClient();
  const { error } = await supabase.from("vehicle_tire_readings").insert({
    account_id: accountId,
    vehicle_id: set.vehicleId,
    tire_set_id: set.id,
    measured_on: parsed.value.measuredOn,
    depth_mm: parsed.value.depthMm,
  });
  if (error) {
    console.error("addTreadReading failed:", error.message);
    return { error: `Couldn't save the reading. ${CONNECTION}` };
  }

  revalidateVehicle();
  return { success: true };
}

/**
 * FR-11: record a rotation. Fields: vehicle_id, rotated_on, odometer, pattern,
 * location, notes, tire_set_id, confirm_regression. When `tire_set_id` is
 * absent the active set is used (`getActiveSet`, AD-7); an empty value means
 * "no specific set". The odometer is raised by the DB trigger (AD-4).
 */
export async function createRotation(
  formData: FormData
): Promise<ActionResult<{ rotationId: string; currentKm: number }>> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = validateRotation(
    {
      rotatedOn: text(formData, "rotated_on"),
      odometer: text(formData, "odometer"),
      pattern: text(formData, "pattern"),
      location: text(formData, "location"),
      notes: text(formData, "notes"),
    },
    { today: getTodayToronto() }
  );
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  let tireSetId: string | null;
  if (formData.has("tire_set_id")) {
    const raw = text(formData, "tire_set_id");
    if (raw === "") {
      tireSetId = null;
    } else {
      const set = await getTireSetById(raw);
      if (!set || set.vehicleId !== vehicle.id) {
        return {
          error: "Tire set not found.",
          fieldErrors: { tire_set_id: "Pick one of your tire sets." },
        };
      }
      if (set.archivedAt) {
        return {
          error: "That tire set is archived.",
          fieldErrors: { tire_set_id: "That tire set is archived." },
        };
      }
      tireSetId = set.id;
    }
  } else {
    tireSetId = (await getActiveSet(vehicle.id))?.set.id ?? null;
  }

  const decision = evaluateEntryOdometer(
    vehicle.currentOdometerKm,
    v.odometerKm,
    v.rotatedOn,
    getTodayToronto()
  );
  if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
    return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_tire_rotations")
    .insert({
      account_id: accountId,
      vehicle_id: vehicle.id,
      tire_set_id: tireSetId,
      rotated_on: v.rotatedOn,
      odometer_km: v.odometerKm,
      pattern: v.pattern,
      location: v.location,
      notes: v.notes,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createRotation failed:", error?.message);
    return { error: `Couldn't save the rotation. ${CONNECTION}` };
  }

  revalidateVehicle();
  return {
    success: true,
    rotationId: data.id,
    currentKm: Math.max(vehicle.currentOdometerKm, v.odometerKm),
  };
}
