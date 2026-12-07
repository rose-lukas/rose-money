"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { seedDefaultIntervals } from "@/lib/vehicle/db/intervals";
import { getCurrentYearMonth } from "@/lib/format";
import { evaluateOdometer } from "@/lib/vehicle/odometer";
import { SELECTED_VEHICLE_COOKIE } from "@/lib/vehicle/selection";
import type { ActionResult } from "@/lib/vehicle/types";
import {
  parseKm,
  validateNewVehicle,
  validateVehicleDetails,
} from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function rememberSelection(vehicleId: string) {
  const cookieStore = await cookies();
  cookieStore.set(SELECTED_VEHICLE_COOKIE, vehicleId, {
    maxAge: ONE_YEAR_SECONDS,
    sameSite: "lax",
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

/** FR-1: add a vehicle. The new vehicle becomes the selected one. */
export async function createVehicle(
  formData: FormData
): Promise<ActionResult<{ vehicleId: string }>> {
  const accountId = await getUserAccountId();

  const parsed = validateNewVehicle(
    {
      make: text(formData, "make"),
      model: text(formData, "model"),
      year: text(formData, "year"),
      plate: text(formData, "plate"),
      vin: text(formData, "vin"),
      odometer: text(formData, "odometer"),
    },
    { currentYear: getCurrentYearMonth().year }
  );
  if (!parsed.ok) {
    return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  }
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .insert({
      account_id: accountId,
      make: v.make,
      model: v.model,
      year: v.year,
      plate: v.plate,
      vin: v.vin,
      initial_odometer_km: v.initialOdometerKm,
      current_odometer_km: v.initialOdometerKm,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createVehicle failed:", error?.message);
    return { error: "Couldn't save the vehicle. Check your connection and try again." };
  }

  // Seed the default intervals silently (AD-5). Best effort: if it fails the
  // dashboard / intervals page seeds the missing rows on the next load.
  await seedDefaultIntervals(data.id, accountId);

  await rememberSelection(data.id);
  revalidateVehicle();
  return { success: true, vehicleId: data.id };
}

/** FR-1: edit make/model/year/plate/VIN. Odometer is changed from the dashboard only. */
export async function updateVehicle(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  const parsed = validateVehicleDetails(
    {
      make: text(formData, "make"),
      model: text(formData, "model"),
      year: text(formData, "year"),
      plate: text(formData, "plate"),
      vin: text(formData, "vin"),
    },
    { currentYear: getCurrentYearMonth().year }
  );
  if (!parsed.ok) {
    return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  }
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ make: v.make, model: v.model, year: v.year, plate: v.plate, vin: v.vin })
    .eq("id", vehicleId)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .select("id");
  if (error) {
    console.error("updateVehicle failed:", error.message);
    return { error: "Couldn't save the vehicle. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Vehicle not found, or it is archived." };

  revalidateVehicle();
  return { success: true };
}

/** FR-1: archive a vehicle. Its data is kept. */
export async function archiveVehicle(vehicleId: string): Promise<ActionResult> {
  const accountId = await getUserAccountId();
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", vehicleId)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .select("id");
  if (error) {
    console.error("archiveVehicle failed:", error.message);
    return { error: "Couldn't archive the vehicle. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Vehicle not found, or already archived." };

  revalidateVehicle();
  return { success: true };
}

/** FR-2 / AD-13: remember the selected vehicle on this device. */
export async function selectVehicle(vehicleId: string): Promise<ActionResult> {
  const accountId = await getUserAccountId();
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  // The cookie is only a preference, but don't store ids that aren't ours.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select("id")
    .eq("id", vehicleId)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .maybeSingle();
  if (error) {
    console.error("selectVehicle failed:", error.message);
    return { error: "Couldn't switch vehicles. Try again." };
  }
  if (!data) return { error: "Vehicle not found, or it is archived." };

  await rememberSelection(data.id);
  revalidateVehicle();
  return { success: true };
}

/**
 * FR-3 / AD-4: set the odometer from the dashboard.
 * Fields: vehicle_id, odometer (new value), expected_km (the value the user was
 * looking at), confirm_regression ("1" once the user accepted a lower value).
 * The write is guarded: it only applies while current_odometer_km still equals
 * expected_km, so a stale screen can't overwrite a newer reading.
 */
export async function setOdometer(
  formData: FormData
): Promise<ActionResult<{ currentKm: number }>> {
  const accountId = await getUserAccountId();

  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  const proposed = parseKm(text(formData, "odometer"));
  if (!proposed.ok) return { error: proposed.error, fieldErrors: { odometer: proposed.error } };

  const expected = parseKm(text(formData, "expected_km"));
  if (!expected.ok) return { error: "Reload the page and try again." };

  const confirmed = text(formData, "confirm_regression") === "1";
  const decision = evaluateOdometer(expected.value, proposed.value);

  // No short-circuit when proposed == expected: the guarded UPDATE below still
  // runs, so a stale screen (DB value moved on) trips the guard and re-prompts.
  if (decision.kind === "regression" && !confirmed) {
    return { needsConfirm: "odometer_regression", currentKm: expected.value };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ current_odometer_km: proposed.value })
    .eq("id", vehicleId)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .eq("current_odometer_km", expected.value)
    .select("id");
  if (error) {
    console.error("setOdometer failed:", error.message);
    return { error: "Couldn't update the odometer. Check your connection and try again." };
  }

  if (!data || data.length === 0) {
    // Guard tripped (or the vehicle is gone): re-prompt with the fresh value.
    const { data: fresh } = await supabase
      .from("vehicles")
      .select("current_odometer_km")
      .eq("id", vehicleId)
      .eq("account_id", accountId)
      .is("archived_at", null)
      .maybeSingle();
    if (!fresh) return { error: "Vehicle not found, or it is archived." };
    const currentKm = Number(fresh.current_odometer_km);
    return {
      error: `The odometer is now ${currentKm.toLocaleString("en-CA")} km (it changed since you opened this). Review and save again.`,
      currentKm,
    };
  }

  revalidateVehicle();
  return { success: true, currentKm: proposed.value };
}
