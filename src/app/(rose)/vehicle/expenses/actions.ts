"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { guardVehicleWritable } from "@/lib/vehicle/db/guards";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getExpenseById, getVehicleById } from "@/lib/vehicle/db/queries";
import type { ActionResult } from "@/lib/vehicle/types";
import { validateExpense } from "@/lib/vehicle/validation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function revalidateVehicle() {
  revalidatePath("/vehicle", "layout");
}

const SAVE_FAILED = "Couldn't save the expense. Check your connection and try again.";

function parseExpense(formData: FormData) {
  return validateExpense(
    {
      category: text(formData, "category"),
      amount: text(formData, "amount"),
      spentOn: text(formData, "spent_on"),
      vendor: text(formData, "vendor"),
      notes: text(formData, "notes"),
    },
    { today: getTodayToronto() }
  );
}

/**
 * FR-19: add a standalone expense (tools, other purchases). Fields:
 * vehicle_id, category, amount, spent_on, vendor, notes. Costs on maintenance
 * entries and parts are never entered here (AD-9): they reach the ledger from
 * their own rows.
 */
export async function createExpense(
  formData: FormData
): Promise<ActionResult<{ expenseId: string; spentOn: string }>> {
  const accountId = await getUserAccountId();

  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };
  const vehicle = await getVehicleById(vehicleId);
  if (!vehicle || vehicle.archivedAt) return { error: "Vehicle not found, or it is archived." };

  const parsed = parseExpense(formData);
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_expenses")
    .insert({
      account_id: accountId,
      vehicle_id: vehicle.id,
      category: v.category,
      amount_cad: v.amountCad,
      spent_on: v.spentOn,
      vendor: v.vendor,
      notes: v.notes,
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("createExpense failed:", error?.message);
    return { error: SAVE_FAILED };
  }

  revalidateVehicle();
  return { success: true, expenseId: data.id, spentOn: v.spentOn };
}

/** FR-19: edit a standalone expense. Same fields as create plus expense_id. */
export async function updateExpense(
  formData: FormData
): Promise<ActionResult<{ expenseId: string; spentOn: string }>> {
  const accountId = await getUserAccountId();

  const existing = await getExpenseById(text(formData, "expense_id"));
  if (!existing || text(formData, "vehicle_id") !== existing.vehicleId) {
    return { error: "Expense not found. It may have been deleted." };
  }
  const blocked = await guardVehicleWritable(existing.vehicleId);
  if (blocked) return blocked;

  const parsed = parseExpense(formData);
  if (!parsed.ok) return { error: "Fix the highlighted fields.", fieldErrors: parsed.errors };
  const v = parsed.value;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_expenses")
    .update({
      category: v.category,
      amount_cad: v.amountCad,
      spent_on: v.spentOn,
      vendor: v.vendor,
      notes: v.notes,
    })
    .eq("id", existing.id)
    .eq("vehicle_id", existing.vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("updateExpense failed:", error.message);
    return { error: SAVE_FAILED };
  }
  if (!data || data.length === 0) return { error: "Expense not found. It may have been deleted." };

  revalidateVehicle();
  return { success: true, expenseId: existing.id, spentOn: v.spentOn };
}

/** FR-19: delete a standalone expense. Fields: expense_id, vehicle_id. */
export async function deleteExpense(formData: FormData): Promise<ActionResult> {
  const accountId = await getUserAccountId();

  const expenseId = text(formData, "expense_id");
  const vehicleId = text(formData, "vehicle_id");
  if (!UUID_RE.test(expenseId) || !UUID_RE.test(vehicleId)) return { error: "Expense not found." };
  const blocked = await guardVehicleWritable(vehicleId);
  if (blocked) return blocked;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicle_expenses")
    .delete()
    .eq("id", expenseId)
    .eq("vehicle_id", vehicleId)
    .eq("account_id", accountId)
    .select("id");
  if (error) {
    console.error("deleteExpense failed:", error.message);
    return { error: "Couldn't delete the expense. Check your connection and try again." };
  }
  if (!data || data.length === 0) return { error: "Expense not found. It may already be deleted." };

  revalidateVehicle();
  return { success: true };
}
