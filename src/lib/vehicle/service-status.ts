import { DUE_SOON_DAYS, DUE_SOON_KM_FRACTION, MAINTENANCE_TYPES, SERVICE_CATALOG, getCatalogEntry, keysSatisfying } from "./catalog";
import { addMonths, daysBetween } from "./dates";
import type {
  DoneRecord,
  IntervalDimension,
  MaintenanceEntry,
  MaintenanceType,
  ServiceInterval,
  ServiceStatus,
} from "./types";

/**
 * Last-done selection and service status (AD-6). Status is a pure read-time
 * function of (interval, last done, current odometer, today); nothing is
 * stored or scheduled. The ordering below is the one shared by the dashboard's
 * "last per Service Type" list and by status.
 */

function compareIso(a: string, b: string): number {
  const x = Date.parse(a);
  const y = Date.parse(b);
  if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Ascending order: later date, then higher odometer, then later created_at is "greater". */
function compareDone(a: DoneRecord, b: DoneRecord): number {
  if (a.performedOn !== b.performedOn) return a.performedOn < b.performedOn ? -1 : 1;
  if (a.odometerKm !== b.odometerKm) return a.odometerKm - b.odometerKm;
  return compareIso(a.createdAt, b.createdAt);
}

function latest<T extends DoneRecord>(records: Iterable<T>): T | null {
  let best: T | null = null;
  for (const record of records) {
    if (best === null || compareDone(record, best) > 0) best = record;
  }
  return best;
}

/**
 * The latest record that counts as "done" for `serviceKey`: by date, then
 * odometer, then created_at. Maintenance entries count when their key equals
 * `serviceKey` or credits it (catalog `credits`); `tire_rotation` is sourced
 * from `rotations` instead of maintenance.
 */
export function pickLastDone(
  serviceKey: string,
  maintenance: readonly MaintenanceEntry[],
  rotations: readonly DoneRecord[] = []
): DoneRecord | null {
  if (getCatalogEntry(serviceKey)?.source === "rotations") return latest(rotations);
  const accepted = new Set(keysSatisfying(serviceKey));
  return latest(maintenance.filter((entry) => accepted.has(entry.serviceKey)));
}

export interface LastPerType {
  serviceType: MaintenanceType;
  /** null = never logged ("No record"). */
  last: MaintenanceEntry | null;
}

/** One row per Service Type, in display order, with the latest entry or null. */
export function lastPerServiceType(maintenance: readonly MaintenanceEntry[]): LastPerType[] {
  return MAINTENANCE_TYPES.map((serviceType) => ({
    serviceType,
    last: latest(maintenance.filter((entry) => entry.serviceType === serviceType)),
  }));
}

export interface ServiceStatusResult {
  status: ServiceStatus;
  /** Odometer at which the km dimension falls due; null when there is no km interval or no record. */
  dueKm: number | null;
  /** Date (`YYYY-MM-DD`) the months dimension falls due; null when there is none or no record. */
  dueOn: string | null;
  /** dueKm − currentKm (negative = past due); null when dueKm is null. */
  remainingKm: number | null;
  /** Whole days from today to dueOn (negative = past due); null when dueOn is null. */
  remainingDays: number | null;
  /** The dimension that trips first; null for no_record. */
  bindingBy: IntervalDimension | null;
}

const NO_RECORD: ServiceStatusResult = {
  status: "no_record",
  dueKm: null,
  dueOn: null,
  remainingKm: null,
  remainingDays: null,
  bindingBy: null,
};

/** Worst-first rank used for the item rollup, the overall rollup and list order. */
const STATUS_RANK: Record<ServiceStatus, number> = {
  overdue: 0,
  due_soon: 1,
  no_record: 2,
  ok: 3,
};

/** Approximate days in an interval month, used only to compare how urgent two dimensions are. */
const DAYS_PER_MONTH = 30;

function dimensionStatus(remaining: number, dueSoonAt: number): ServiceStatus {
  if (remaining < 0) return "overdue";
  return remaining <= dueSoonAt ? "due_soon" : "ok";
}

/**
 * Status of one interval (AD-6). A dimension is overdue when strictly past
 * (`currentKm > dueKm` or `today > dueOn`), due soon when not overdue and within
 * 10% of the km interval or 30 days, else ok. The item is the worst dimension
 * ("whichever comes first"); `bindingBy` is that dimension, or on equal status
 * the one with the smaller share of its interval left (km on an exact tie).
 * No matching record → `no_record` (never overdue). Callers skip disabled
 * intervals (see `buildServiceStatusRows`).
 */
export function computeServiceStatus(input: {
  interval: Pick<ServiceInterval, "intervalKm" | "intervalMonths">;
  lastDone: DoneRecord | null;
  currentKm: number;
  today: string;
}): ServiceStatusResult {
  const { interval, lastDone, currentKm, today } = input;
  if (!lastDone) return NO_RECORD;
  const { intervalKm, intervalMonths } = interval;
  if (intervalKm === null && intervalMonths === null) return NO_RECORD;

  const dueKm = intervalKm === null ? null : lastDone.odometerKm + intervalKm;
  const dueOn = intervalMonths === null ? null : addMonths(lastDone.performedOn, intervalMonths);
  const remainingKm = dueKm === null ? null : dueKm - currentKm;
  const remainingDays = dueOn === null ? null : daysBetween(today, dueOn);

  const dimensions: { dim: IntervalDimension; status: ServiceStatus; share: number }[] = [];
  if (remainingKm !== null && intervalKm !== null) {
    dimensions.push({
      dim: "km",
      status: dimensionStatus(remainingKm, intervalKm * DUE_SOON_KM_FRACTION + 1e-9),
      share: remainingKm / intervalKm,
    });
  }
  if (remainingDays !== null && intervalMonths !== null) {
    dimensions.push({
      dim: "months",
      status: dimensionStatus(remainingDays, DUE_SOON_DAYS),
      share: remainingDays / (intervalMonths * DAYS_PER_MONTH),
    });
  }
  // Stable sort: km stays ahead of months on a full tie.
  dimensions.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.share - b.share);
  const binding = dimensions[0];

  return { status: binding.status, dueKm, dueOn, remainingKm, remainingDays, bindingBy: binding.dim };
}

/**
 * Overall rollup (AD-6): the worst of overdue > due_soon > ok among intervals
 * that have a record. `no_record` is ignored; if nothing has a record (or
 * there are no enabled intervals) the overall is `no_record`.
 */
export function overallStatus(statuses: readonly ServiceStatus[]): ServiceStatus {
  let overall: ServiceStatus = "no_record";
  for (const status of statuses) {
    if (status === "no_record") continue;
    if (overall === "no_record" || STATUS_RANK[status] < STATUS_RANK[overall]) overall = status;
  }
  return overall;
}

export interface StatusSummary {
  overall: ServiceStatus;
  overdue: number;
  dueSoon: number;
}

/** Overall status plus the counts the banner prints ("2 overdue · 1 due soon"). */
export function summarizeStatuses(statuses: readonly ServiceStatus[]): StatusSummary {
  return {
    overall: overallStatus(statuses),
    overdue: statuses.filter((status) => status === "overdue").length,
    dueSoon: statuses.filter((status) => status === "due_soon").length,
  };
}

export interface ServiceStatusRow {
  interval: ServiceInterval;
  /** The record that status was measured from; null = no record. */
  lastDone: DoneRecord | null;
  result: ServiceStatusResult;
}

/** Smallest share of an interval still left, across its dimensions (lower = more urgent). */
function urgency(row: ServiceStatusRow): number {
  const { interval, result } = row;
  const shares: number[] = [];
  if (result.remainingKm !== null && interval.intervalKm) {
    shares.push(result.remainingKm / interval.intervalKm);
  }
  if (result.remainingDays !== null && interval.intervalMonths) {
    shares.push(result.remainingDays / (interval.intervalMonths * DAYS_PER_MONTH));
  }
  return shares.length > 0 ? Math.min(...shares) : Number.POSITIVE_INFINITY;
}

function catalogIndex(key: string): number {
  const index = SERVICE_CATALOG.findIndex((entry) => entry.key === key);
  return index === -1 ? SERVICE_CATALOG.length : index;
}

/**
 * One status row per **enabled** interval, worst first (Overdue → Due soon →
 * No record → OK), ties by nearest due, then catalog order. `tire_rotation`
 * is measured from `rotations`; every other key from maintenance entries via
 * `pickLastDone` (so credits apply). The dashboard and the intervals screen
 * both use this one function.
 */
export function buildServiceStatusRows(input: {
  intervals: readonly ServiceInterval[];
  maintenance: readonly MaintenanceEntry[];
  rotations: readonly DoneRecord[];
  currentKm: number;
  today: string;
}): ServiceStatusRow[] {
  const { intervals, maintenance, rotations, currentKm, today } = input;
  const rows = intervals
    .filter((interval) => interval.enabled)
    .map((interval): ServiceStatusRow => {
      const lastDone = pickLastDone(interval.serviceKey, maintenance, rotations);
      return { interval, lastDone, result: computeServiceStatus({ interval, lastDone, currentKm, today }) };
    });
  return rows.sort(
    (a, b) =>
      STATUS_RANK[a.result.status] - STATUS_RANK[b.result.status] ||
      urgency(a) - urgency(b) ||
      catalogIndex(a.interval.serviceKey) - catalogIndex(b.interval.serviceKey)
  );
}
