"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { vehicleWriteError } from "@/lib/vehicle/archive";
import { guardVehicleWritable } from "@/lib/vehicle/db/guards";
import { formatCalendarDate } from "@/lib/vehicle/format";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getIssueById,
  getMaintenanceById,
  getPartById,
  getVehicleById,
} from "@/lib/vehicle/db/queries";
import { diffDtcs } from "@/lib/vehicle/issues";
import { evaluateEntryOdometer } from "@/lib/vehicle/odometer";
import type { ActionResult, FieldErrors, IssueDtc, Vehicle } from "@/lib/vehicle/types";
import {
  parseDtcDrafts,
  validateIssue,
  validateIssueNote,
  validateResolution,
  type IssueDetails,
} from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

const SAVE_FAILED = "Couldn't save the issue. Check your connection and try again.";
const INVALID = "Fix the highlighted fields.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** An active (non-archived) vehicle of the current account, or null. */
async function loadActiveVehicle(vehicleId: string): Promise<Vehicle | null> {
  if (!UUID_RE.test(vehicleId)) return null;
  const vehicle = await getVehicleById(vehicleId);
  return vehicle && !vehicle.archivedAt ? vehicle : null;
}

/** Shared FormData -> validated issue fields (AD-12 step 2). `today` is Toronto, computed here. */
function parseIssue(formData: FormData) {
  return validateIssue(
    {
      title: text(formData, "title"),
      symptoms: text(formData, "symptoms"),
      noticedOn: text(formData, "noticed_on"),
      odometer: text(formData, "odometer"),
      status: text(formData, "status"),
      notes: text(formData, "notes"),
    },
    { today: getTodayToronto() }
  );
}

/**
 * Writes the difference between the issue's stored DTCs and the desired list:
 * inserts new codes and updates changed descriptions first, deletes removed
 * codes second, so a failure part-way never loses a code that should stay.
 * Returns false when any write failed.
 */
async function syncDtcs(
  supabase: Supabase,
  scope: { accountId: string; vehicleId: string; issueId: string },
  current: readonly IssueDtc[],
  desired: readonly IssueDtc[]
): Promise<boolean> {
  const { remove, upsert } = diffDtcs(current, desired);

  if (upsert.length > 0) {
    const { error } = await supabase.from("vehicle_issue_dtcs").upsert(
      upsert.map((dtc) => ({
        account_id: scope.accountId,
        vehicle_id: scope.vehicleId,
        issue_id: scope.issueId,
        code: dtc.code,
        description: dtc.description,
      })),
      { onConflict: "issue_id,code" }
    );
    if (error) {
      console.error("syncDtcs upsert failed:", error.message);
      return false;
    }
  }
  if (remove.length > 0) {
    const { error } = await supabase
      .from("vehicle_issue_dtcs")
      .delete()
      .eq("account_id", scope.accountId)
      .eq("issue_id", scope.issueId)
      .in("code", remove);
    if (error) {
      console.error("syncDtcs delete failed:", error.message);
      return false;
    }
  }
  return true;
}

/**
 * FR-21/22: report an issue. Fields: vehicle_id, title, symptoms, noticed_on,
 * odometer (optional), status ("open" | "diagnosing"), notes, dtcs (JSON array
 * of { code, description }), confirm_regression ("1" after the user accepted a
 * lower reading). The vehicle odometer is raised by the DB trigger (AD-4). The
 * issue and its codes are two writes; if the codes fail the new issue is
 * removed again so a retry starts clean.
 */
export async function createIssue(
  formData: FormData
): Promise<ActionResult<{ issueId: string }>> {
  const accountId = await getUserAccountId();

  const vehicle = await loadActiveVehicle(text(formData, "vehicle_id"));
  if (!vehicle) return { error: "Vehicle not found, or it is archived." };

  const parsed = parseIssue(formData);
  const dtcs = parseDtcDrafts(text(formData, "dtcs"));
  if (!parsed.ok || !dtcs.ok) {
    const errors: FieldErrors = parsed.ok ? {} : { ...parsed.errors };
    if (!dtcs.ok) errors.dtcs = dtcs.error;
    return { error: INVALID, fieldErrors: errors };
  }
  const v: IssueDetails = parsed.value;

  if (v.odometerKm !== null) {
    const decision = evaluateEntryOdometer(
      vehicle.currentOdometerKm,
      v.odometerKm,
      v.noticedOn,
      getTodayToronto()
    );
    if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .insert({
      account_id: accountId,
      vehicle_id: vehicle.id,
      title: v.title,
      symptoms: v.symptoms,
      noticed_on: v.noticedOn,
      odometer_km: v.odometerKm,
      status: v.status,
      troubleshooting_notes: v.troubleshootingNotes,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createIssue failed:", error?.message);
    return { error: SAVE_FAILED };
  }

  const saved = await syncDtcs(
    supabase,
    { accountId, vehicleId: vehicle.id, issueId: data.id },
    [],
    dtcs.value
  );
  if (!saved) {
    await supabase
      .from("vehicle_issues")
      .delete()
      .eq("id", data.id)
      .eq("account_id", accountId);
    return { error: SAVE_FAILED };
  }

  revalidateVehicle();
  return { success: true, issueId: data.id };
}

/**
 * FR-21/22: edit an issue. Same fields as create plus issue_id. The status is
 * only written while the issue is not resolved (resolving and re-opening have
 * their own actions). The regression guard only runs when the reading itself
 * changed. A resolved issue's date noticed can't move past its resolved date.
 */
export async function updateIssue(
  formData: FormData
): Promise<ActionResult<{ issueId: string }>> {
  const accountId = await getUserAccountId();

  const issueId = text(formData, "issue_id");
  if (!UUID_RE.test(issueId)) return { error: "Issue not found." };

  const existing = await getIssueById(issueId);
  if (!existing || text(formData, "vehicle_id") !== existing.vehicleId) {
    return { error: "Issue not found. It may have been deleted." };
  }

  const parsed = parseIssue(formData);
  const dtcs = parseDtcDrafts(text(formData, "dtcs"));
  const errors: FieldErrors = parsed.ok ? {} : { ...parsed.errors };
  if (!dtcs.ok) errors.dtcs = dtcs.error;
  if (parsed.ok && existing.resolvedOn && parsed.value.noticedOn > existing.resolvedOn) {
    errors.noticed_on = `Can't be after the date it was resolved (${formatCalendarDate(existing.resolvedOn)}).`;
  }
  if (!parsed.ok || !dtcs.ok || Object.keys(errors).length > 0) {
    return { error: INVALID, fieldErrors: errors };
  }
  const v = parsed.value;

  const vehicle = await getVehicleById(existing.vehicleId);
  const blocked = vehicleWriteError(vehicle);
  if (blocked || !vehicle) return blocked ?? { error: "Vehicle not found." };

  if (v.odometerKm !== null && v.odometerKm !== existing.odometerKm) {
    const decision = evaluateEntryOdometer(
      vehicle.currentOdometerKm,
      v.odometerKm,
      v.noticedOn,
      getTodayToronto()
    );
    if (decision.kind === "regression" && text(formData, "confirm_regression") !== "1") {
      return { needsConfirm: "odometer_regression", currentKm: vehicle.currentOdometerKm };
    }
  }

  // Codes first, issue row last (AD-12): a failed write never loses codes that
  // should stay, and a retry of the same form converges.
  const supabase = await createClient();
  const synced = await syncDtcs(
    supabase,
    { accountId, vehicleId: existing.vehicleId, issueId },
    existing.dtcs,
    dtcs.value
  );
  if (!synced) return { error: SAVE_FAILED };

  const { data, error } = await supabase
    .from("vehicle_issues")
    .update({
      title: v.title,
      symptoms: v.symptoms,
      noticed_on: v.noticedOn,
      odometer_km: v.odometerKm,
      troubleshooting_notes: v.troubleshootingNotes,
      ...(existing.status === "resolved" ? {} : { status: v.status }),
    })
    .eq("id", issueId)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updateIssue failed:", error.message);
    return { error: SAVE_FAILED };
  }
  if (!data || data.length === 0) return { error: "Issue not found. It may have been deleted." };

  revalidateVehicle();
  return { success: true, issueId };
}

/**
 * UX §6.6 "Add note": appends a dated line to the troubleshooting notes.
 * Fields: issue_id, note.
 */
export async function addIssueNote(
  formData: FormData
): Promise<ActionResult<{ issueId: string }>> {
  const accountId = await getUserAccountId();

  const issueId = text(formData, "issue_id");
  if (!UUID_RE.test(issueId)) return { error: "Issue not found." };
  const first = await getIssueById(issueId);
  if (!first) return { error: "Issue not found. It may have been deleted." };
  const blocked = await guardVehicleWritable(first.vehicleId);
  if (blocked) return blocked;

  const supabase = await createClient();
  let existing = first;

  // The update only applies while the notes are still what we read, so two
  // quick notes can't overwrite each other. On a miss, re-read and retry once.
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = validateIssueNote(
      text(formData, "note"),
      existing.troubleshootingNotes,
      getTodayToronto()
    );
    if (!result.ok) return { error: result.error, fieldErrors: { note: result.error } };

    const base = supabase
      .from("vehicle_issues")
      .update({ troubleshooting_notes: result.notes })
      .eq("id", issueId)
      .eq("vehicle_id", existing.vehicleId)
      .eq("account_id", accountId);
    const { data, error } = await (existing.troubleshootingNotes === null
      ? base.is("troubleshooting_notes", null)
      : base.eq("troubleshooting_notes", existing.troubleshootingNotes)
    ).select("id");
    if (error) {
      console.error("addIssueNote failed:", error.message);
      return { error: "Couldn't save the note. Check your connection and try again." };
    }
    if (data && data.length > 0) {
      revalidateVehicle();
      return { success: true, issueId };
    }

    const fresh = await getIssueById(issueId);
    if (!fresh) return { error: "Issue not found. It may have been deleted." };
    existing = fresh;
  }
  return { error: "The notes changed while you were saving. Reload the issue and add the note again." };
}

/**
 * FR-21/23: resolve an issue (also used to edit an existing resolution).
 * Fields: issue_id, resolution, resolved_on, fix (`maintenance:<id>` |
 * `part:<id>` | blank). Resolution text and date are required; the linked
 * record, when given, must belong to the same vehicle (RLS + composite FK also
 * enforce it) and is stored in exactly one of the two link columns.
 */
export async function resolveIssue(
  formData: FormData
): Promise<ActionResult<{ issueId: string }>> {
  const accountId = await getUserAccountId();

  const issueId = text(formData, "issue_id");
  if (!UUID_RE.test(issueId)) return { error: "Issue not found." };
  const existing = await getIssueById(issueId);
  if (!existing) return { error: "Issue not found. It may have been deleted." };
  const blocked = await guardVehicleWritable(existing.vehicleId);
  if (blocked) return blocked;

  const parsed = validateResolution(
    {
      resolution: text(formData, "resolution"),
      resolvedOn: text(formData, "resolved_on"),
      fix: text(formData, "fix"),
    },
    { today: getTodayToronto(), noticedOn: existing.noticedOn }
  );
  if (!parsed.ok) return { error: INVALID, fieldErrors: parsed.errors };
  const v = parsed.value;

  if (v.fix) {
    const record =
      v.fix.kind === "maintenance"
        ? await getMaintenanceById(v.fix.id)
        : await getPartById(v.fix.id);
    if (!record || record.vehicleId !== existing.vehicleId) {
      return {
        error: INVALID,
        fieldErrors: { fix: "That repair wasn't found. Pick another or leave it blank." },
      };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .update({
      status: "resolved",
      resolution: v.resolution,
      resolved_on: v.resolvedOn,
      resolved_by_maintenance_id: v.fix?.kind === "maintenance" ? v.fix.id : null,
      resolved_by_part_id: v.fix?.kind === "part" ? v.fix.id : null,
    })
    .eq("id", issueId)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("resolveIssue failed:", error.message);
    return { error: "Couldn't resolve the issue. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Issue not found. It may have been deleted." };

  revalidateVehicle();
  return { success: true, issueId };
}

/** Re-opens a resolved issue: back to Open, resolution, date and fix link cleared. Fields: issue_id. */
export async function reopenIssue(
  formData: FormData
): Promise<ActionResult<{ issueId: string }>> {
  const accountId = await getUserAccountId();

  const issueId = text(formData, "issue_id");
  if (!UUID_RE.test(issueId)) return { error: "Issue not found." };
  const existing = await getIssueById(issueId);
  if (!existing) return { error: "Issue not found. It may have been deleted." };
  const blocked = await guardVehicleWritable(existing.vehicleId);
  if (blocked) return blocked;
  if (existing.status !== "resolved") return { error: "This issue isn't resolved." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .update({
      status: "open",
      resolution: null,
      resolved_on: null,
      resolved_by_maintenance_id: null,
      resolved_by_part_id: null,
    })
    .eq("id", issueId)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("reopenIssue failed:", error.message);
    return { error: "Couldn't re-open the issue. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Issue not found. It may have been deleted." };

  revalidateVehicle();
  return { success: true, issueId };
}

/** FR-21: delete an issue (its codes go with it). Fields: issue_id, vehicle_id. Never lowers the odometer. */
export async function deleteIssue(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const issueId = text(formData, "issue_id");
  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(issueId) || !UUID_RE.test(vehicleId)) return { error: "Issue not found." };
  const blocked = await guardVehicleWritable(vehicleId);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .delete()
    .eq("id", issueId)
    .eq("vehicle_id", vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("deleteIssue failed:", error.message);
    return { error: "Couldn't delete the issue. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Issue not found. It may already be deleted." };

  revalidateVehicle();
  return { success: true };
}
