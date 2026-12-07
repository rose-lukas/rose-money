import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getUserAccountId } from "@/lib/account";
import { resolveSelectedVehicle, SELECTED_VEHICLE_COOKIE } from "../selection";
import { maintenanceLinkLabel } from "../parts";
import { HISTORY_PAGE_SIZE, historyEventTypes, likePattern, type HistoryFilter } from "../history";
import { partLinkLabel } from "../issues";
import { activeSet, type ActiveTireSet } from "../tires";
import type {
  HistoryEvent,
  Issue,
  LedgerRow,
  MaintenanceEntry,
  Part,
  SpendTotalRow,
  StandaloneExpense,
  TireInstallation,
  TireRotation,
  TireSet,
  TreadReading,
  Vehicle,
} from "../types";
import {
  EXPENSE_COLUMNS,
  HISTORY_COLUMNS,
  ISSUE_COLUMNS,
  ISSUE_DTC_COLUMNS,
  LEDGER_COLUMNS,
  MAINTENANCE_COLUMNS,
  PART_COLUMNS,
  TIRE_INSTALLATION_COLUMNS,
  TIRE_ROTATION_COLUMNS,
  TIRE_SET_COLUMNS,
  TREAD_READING_COLUMNS,
  groupDtcsByIssue,
  toHistoryEvent,
  toIssue,
  toLedgerRow,
  toMaintenanceEntry,
  toPart,
  toSpendTotalRow,
  toStandaloneExpense,
  toTireInstallation,
  toTireRotation,
  toTireSet,
  toTreadReading,
  toVehicle,
  VEHICLE_COLUMNS,
  type ExpenseRow,
  type HistoryDbRow,
  type IssueDtcRow,
  type IssueRow,
  type LedgerDbRow,
  type MaintenanceRow,
  type PartRow,
  type SpendTotalDbRow,
  type TireInstallationRow,
  type TireRotationRow,
  type TireSetRow,
  type TreadReadingRow,
  type VehicleRow,
} from "./mappers";

/** One membership lookup per request. */
const getAccountId = cache(() => getUserAccountId());

/** Active (non-archived) vehicles, oldest first. */
export const getActiveVehicles = cache(async (): Promise<Vehicle[]> => {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicles")
    .select(VEHICLE_COLUMNS)
    .eq("account_id", accountId)
    .is("archived_at", null)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new Error(`Couldn't load vehicles: ${error.message}`);
  return ((data ?? []) as unknown as VehicleRow[]).map(toVehicle);
});

/** Archived vehicles, most recently archived first. */
export const getArchivedVehicles = cache(async (): Promise<Vehicle[]> => {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicles")
    .select(VEHICLE_COLUMNS)
    .eq("account_id", accountId)
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false });
  if (error) throw new Error(`Couldn't load archived vehicles: ${error.message}`);
  return ((data ?? []) as unknown as VehicleRow[]).map(toVehicle);
});

/** A single vehicle of the current account (active or archived), or null. */
export async function getVehicleById(id: string): Promise<Vehicle | null> {
  // Malformed ids would make Postgres raise a uuid cast error; treat as not found.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicles")
    .select(VEHICLE_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the vehicle: ${error.message}`);
  return data ? toVehicle(data as unknown as VehicleRow) : null;
}

/**
 * The vehicle every page operates on (AD-13): cookie `rose_vehicle` if it names
 * an active vehicle, else the oldest active one, else null (empty state).
 * Layouts never call this; each page does.
 */
export const getSelectedVehicle = cache(async (): Promise<Vehicle | null> => {
  const [vehicles, cookieStore] = await Promise.all([getActiveVehicles(), cookies()]);
  return resolveSelectedVehicle(vehicles, cookieStore.get(SELECTED_VEHICLE_COOKIE)?.value);
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * All maintenance entries for a vehicle, newest first (FR-6): performed_on,
 * then odometer, then created_at. Callers filter by Service Type in TS.
 */
export async function listMaintenance(vehicleId: string): Promise<MaintenanceEntry[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_maintenance")
    .select(MAINTENANCE_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("performed_on", { ascending: false })
    .order("odometer_km", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load maintenance entries: ${error.message}`);
  return ((data ?? []) as unknown as MaintenanceRow[]).map(toMaintenanceEntry);
}

/** One maintenance entry of the current account, or null. */
export async function getMaintenanceById(id: string): Promise<MaintenanceEntry | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_maintenance")
    .select(MAINTENANCE_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the maintenance entry: ${error.message}`);
  return data ? toMaintenanceEntry(data as unknown as MaintenanceRow) : null;
}

/** All tire sets of a vehicle (active and archived), newest first. */
export async function listTireSets(vehicleId: string): Promise<TireSet[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_sets")
    .select(TIRE_SET_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load tire sets: ${error.message}`);
  return ((data ?? []) as unknown as TireSetRow[]).map(toTireSet);
}

/** One tire set of the current account, or null. */
export async function getTireSetById(id: string): Promise<TireSet | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_sets")
    .select(TIRE_SET_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the tire set: ${error.message}`);
  return data ? toTireSet(data as unknown as TireSetRow) : null;
}

/** Every installation of a vehicle, newest first (open one included). */
export async function listInstallations(vehicleId: string): Promise<TireInstallation[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_installations")
    .select(TIRE_INSTALLATION_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("installed_on", { ascending: false })
    .order("installed_odometer_km", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load tire installations: ${error.message}`);
  return ((data ?? []) as unknown as TireInstallationRow[]).map(toTireInstallation);
}

/** The vehicle's open installation (a set is on the car), or null. */
export async function getOpenInstallation(vehicleId: string): Promise<TireInstallation | null> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_installations")
    .select(TIRE_INSTALLATION_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .is("removed_on", null)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the installed tire set: ${error.message}`);
  return data ? toTireInstallation(data as unknown as TireInstallationRow) : null;
}

/** Tread readings of one set; order is applied by the pure `treadDeltas()`. */
export async function listTreadReadings(tireSetId: string): Promise<TreadReading[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_readings")
    .select(TREAD_READING_COLUMNS)
    .eq("account_id", accountId)
    .eq("tire_set_id", tireSetId);
  if (error) throw new Error(`Couldn't load tread readings: ${error.message}`);
  return ((data ?? []) as unknown as TreadReadingRow[]).map(toTreadReading);
}

/** Rotations of a vehicle (any set), newest first (FR-12). */
export async function listRotations(vehicleId: string): Promise<TireRotation[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_tire_rotations")
    .select(TIRE_ROTATION_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("rotated_on", { ascending: false })
    .order("odometer_km", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load rotations: ${error.message}`);
  return ((data ?? []) as unknown as TireRotationRow[]).map(toTireRotation);
}

export interface TireOverview {
  sets: TireSet[];
  installations: TireInstallation[];
  rotations: TireRotation[];
  /** The set on the vehicle (same pure `activeSet()` that `getActiveSet` uses). */
  active: ActiveTireSet | null;
}

/** Everything the Tires screen and the dashboard card derive their figures from. */
export async function loadTireOverview(vehicleId: string): Promise<TireOverview> {
  const [sets, installations, rotations] = await Promise.all([
    listTireSets(vehicleId),
    listInstallations(vehicleId),
    listRotations(vehicleId),
  ]);
  return { sets, installations, rotations, active: activeSet(sets, installations) };
}

/**
 * The set currently on the vehicle, or null (AD-7). The one place the
 * "active set" is resolved for writes: the rotation action calls it for the
 * default tire_set_id, and the dashboard shows it. Delegates to the pure
 * `activeSet()`.
 */
export async function getActiveSet(vehicleId: string): Promise<ActiveTireSet | null> {
  const [sets, installations] = await Promise.all([
    listTireSets(vehicleId),
    listInstallations(vehicleId),
  ]);
  return activeSet(sets, installations);
}

/** All parts of a vehicle, newest install first (installed_on, odometer, created_at). Callers filter in TS. */
export async function listParts(vehicleId: string): Promise<Part[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_parts")
    .select(PART_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("installed_on", { ascending: false })
    .order("installed_odometer_km", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load parts: ${error.message}`);
  return ((data ?? []) as unknown as PartRow[]).map(toPart);
}

/** How many recent maintenance entries the part form's link select offers. */
const LINK_OPTION_COUNT = 30;

/**
 * Options for the part form's "link to a maintenance entry" select: the most
 * recent entries, plus the currently linked one even when it is older.
 */
export async function listMaintenanceLinkOptions(
  vehicleId: string,
  linkedEntryId: string | null = null
): Promise<{ id: string; label: string }[]> {
  const entries = await listMaintenance(vehicleId);
  const recent = entries.slice(0, LINK_OPTION_COUNT);
  const linked =
    linkedEntryId && !recent.some((entry) => entry.id === linkedEntryId)
      ? entries.find((entry) => entry.id === linkedEntryId)
      : undefined;
  return (linked ? [...recent, linked] : recent).map((entry) => ({
    id: entry.id,
    label: maintenanceLinkLabel(entry),
  }));
}

/** One part of the current account, or null. */
export async function getPartById(id: string): Promise<Part | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_parts")
    .select(PART_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the part: ${error.message}`);
  return data ? toPart(data as unknown as PartRow) : null;
}

/** One standalone expense of the current account, or null. */
export async function getExpenseById(id: string): Promise<StandaloneExpense | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_expenses")
    .select(EXPENSE_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the expense: ${error.message}`);
  return data ? toStandaloneExpense(data as unknown as ExpenseRow) : null;
}

/**
 * Ledger rows (maintenance + part + standalone costs, no copies; AD-9) for one
 * vehicle, newest first. `year` null = all time. Read-only; edits go to the
 * source record.
 */
export async function listLedger(vehicleId: string, year: number | null): Promise<LedgerRow[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  let query = supabase
    .from("vehicle_expense_ledger")
    .select(LEDGER_COLUMNS)
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId);
  if (year !== null) {
    query = query.gte("spent_on", `${year}-01-01`).lte("spent_on", `${year}-12-31`);
  }
  const { data, error } = await query
    .order("spent_on", { ascending: false })
    .order("source_type", { ascending: true })
    .order("source_id", { ascending: false });
  if (error) throw new Error(`Couldn't load expenses: ${error.message}`);
  return ((data ?? []) as unknown as LedgerDbRow[]).map(toLedgerRow);
}

/** The calendar year of the vehicle's oldest ledger row, or null when there is none (year switcher bound). */
export async function getEarliestSpendYear(vehicleId: string): Promise<number | null> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_expense_ledger")
    .select("spent_on")
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId)
    .order("spent_on", { ascending: true })
    .limit(1);
  if (error) throw new Error(`Couldn't load expenses: ${error.message}`);
  const first = (data ?? [])[0] as { spent_on: string } | undefined;
  return first ? Number(first.spent_on.slice(0, 4)) : null;
}

/**
 * Spend per category (plus the SQL grand total on every row) from the
 * `vehicle_spend_totals` RPC; `year` null = all time. The only source of spend
 * figures: the Expenses page and the dashboard year-to-date card both call it,
 * and nothing sums money in TS (AD-9).
 */
export async function getSpendTotals(
  vehicleId: string,
  year: number | null
): Promise<SpendTotalRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("vehicle_spend_totals", {
    p_vehicle_id: vehicleId,
    p_year: year,
  });
  if (error) throw new Error(`Couldn't load spending totals: ${error.message}`);
  return ((data ?? []) as SpendTotalDbRow[]).map(toSpendTotalRow);
}

/** All issues of a vehicle with their DTCs, newest noticed first. Callers filter in TS. */
export async function listIssues(vehicleId: string): Promise<Issue[]> {
  const supabase = await createClient();
  const accountId = await getAccountId();
  const [issuesResult, dtcsResult] = await Promise.all([
    supabase
      .from("vehicle_issues")
      .select(ISSUE_COLUMNS)
      .eq("account_id", accountId)
      .eq("vehicle_id", vehicleId)
      .order("noticed_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase
      .from("vehicle_issue_dtcs")
      .select(ISSUE_DTC_COLUMNS)
      .eq("account_id", accountId)
      .eq("vehicle_id", vehicleId),
  ]);
  if (issuesResult.error) throw new Error(`Couldn't load issues: ${issuesResult.error.message}`);
  if (dtcsResult.error) throw new Error(`Couldn't load trouble codes: ${dtcsResult.error.message}`);
  const dtcs = groupDtcsByIssue((dtcsResult.data ?? []) as unknown as IssueDtcRow[]);
  return ((issuesResult.data ?? []) as unknown as IssueRow[]).map((row) =>
    toIssue(row, dtcs.get(row.id) ?? [])
  );
}

/** One issue of the current account with its DTCs, or null. */
export async function getIssueById(id: string): Promise<Issue | null> {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .select(ISSUE_COLUMNS)
    .eq("id", id)
    .eq("account_id", accountId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the issue: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as IssueRow;

  const dtcsResult = await supabase
    .from("vehicle_issue_dtcs")
    .select(ISSUE_DTC_COLUMNS)
    .eq("account_id", accountId)
    .eq("issue_id", id);
  if (dtcsResult.error) throw new Error(`Couldn't load trouble codes: ${dtcsResult.error.message}`);
  const dtcs = groupDtcsByIssue((dtcsResult.data ?? []) as unknown as IssueDtcRow[]);
  return toIssue(row, dtcs.get(id) ?? []);
}

/**
 * Issues that name this maintenance entry or part as their fix (FR-23: the
 * linked record shows "Resolved issue: <title>"). Newest first.
 */
export async function listIssuesResolvedBy(
  kind: "maintenance" | "part",
  recordId: string
): Promise<{ id: string; title: string }[]> {
  if (!UUID_RE.test(recordId)) return [];
  const supabase = await createClient();
  const accountId = await getAccountId();
  const { data, error } = await supabase
    .from("vehicle_issues")
    .select("id, title")
    .eq("account_id", accountId)
    .eq(kind === "maintenance" ? "resolved_by_maintenance_id" : "resolved_by_part_id", recordId)
    .order("noticed_on", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw new Error(`Couldn't load linked issues: ${error.message}`);
  return (data ?? []) as { id: string; title: string }[];
}

export interface FixOptions {
  maintenance: { id: string; label: string }[];
  parts: { id: string; label: string }[];
}

/**
 * Options for the resolve form's "linked fix" picker: the most recent
 * maintenance entries and parts, plus the currently linked record even when it
 * is older (and the entry just logged via "＋ Log the repair").
 */
export async function listFixOptions(
  vehicleId: string,
  include: { maintenanceId?: string | null; partId?: string | null } = {}
): Promise<FixOptions> {
  const [entries, parts] = await Promise.all([listMaintenance(vehicleId), listParts(vehicleId)]);

  const recentEntries = entries.slice(0, LINK_OPTION_COUNT);
  const extraEntry =
    include.maintenanceId && !recentEntries.some((e) => e.id === include.maintenanceId)
      ? entries.find((e) => e.id === include.maintenanceId)
      : undefined;

  const recentParts = parts.slice(0, LINK_OPTION_COUNT);
  const extraPart =
    include.partId && !recentParts.some((p) => p.id === include.partId)
      ? parts.find((p) => p.id === include.partId)
      : undefined;

  return {
    maintenance: (extraEntry ? [...recentEntries, extraEntry] : recentEntries).map((entry) => ({
      id: entry.id,
      label: maintenanceLinkLabel(entry),
    })),
    parts: (extraPart ? [...recentParts, extraPart] : recentParts).map((part) => ({
      id: part.id,
      label: partLinkLabel(part),
    })),
  };
}

/** `null` = count only (no rows); otherwise the inclusive row window to fetch. */
type HistoryWindow = { from: number; to: number } | null;

async function runHistoryQuery(
  vehicleId: string,
  filter: HistoryFilter,
  window: HistoryWindow
): Promise<{ events: HistoryEvent[]; total: number }> {
  const supabase = await createClient();
  const accountId = await getAccountId();

  let query = supabase
    .from("vehicle_history")
    .select(window ? HISTORY_COLUMNS : "source_id", { count: "exact", head: window === null })
    .eq("account_id", accountId)
    .eq("vehicle_id", vehicleId);

  // Every filter ANDs onto the same query (FR-25).
  const eventTypes = historyEventTypes(filter.types);
  if (eventTypes) query = query.in("event_type", eventTypes);
  if (filter.from) query = query.gte("occurred_on", filter.from);
  if (filter.to) query = query.lte("occurred_on", filter.to);
  if (filter.minKm !== null) query = query.gte("odometer_km", filter.minKm);
  if (filter.maxKm !== null) query = query.lte("odometer_km", filter.maxKm);
  const pattern = likePattern(filter.q);
  if (pattern) query = query.ilike("search_text", pattern);

  if (window) {
    query = query
      .order("occurred_on", { ascending: false })
      .order("odometer_km", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("event_type", { ascending: true })
      .order("source_id", { ascending: true })
      .range(window.from, window.to);
  }

  const { data, error, count } = await query;
  if (error) throw new Error(`Couldn't load history: ${error.message}`);
  const events = window ? ((data ?? []) as unknown as HistoryDbRow[]).map(toHistoryEvent) : [];
  return { events, total: count ?? events.length };
}

/**
 * The History timeline (FR-24/25) from the `vehicle_history` view: filters
 * AND-combined in SQL, newest first, `page` pages of 50 shown cumulatively
 * ("Load more"). `total` is the exact number of matches.
 */
export async function queryHistory(
  vehicleId: string,
  filter: HistoryFilter,
  page: number
): Promise<{ events: HistoryEvent[]; total: number }> {
  return runHistoryQuery(vehicleId, filter, { from: 0, to: page * HISTORY_PAGE_SIZE - 1 });
}

/** Number of History rows matching a filter (the filter sheet's live count). */
export async function countHistory(vehicleId: string, filter: HistoryFilter): Promise<number> {
  return (await runHistoryQuery(vehicleId, filter, null)).total;
}
