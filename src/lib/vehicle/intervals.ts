import {
  DEFAULT_SERVICE_INTERVALS,
  SERVICE_CATALOG,
  deriveServiceType,
  type DefaultServiceInterval,
} from "./catalog";
import { addMonths } from "./dates";
import { formatCalendarDate, formatKm } from "./format";
import type { ServiceStatusRow } from "./service-status";
import type { DoneRecord, ServiceInterval } from "./types";

/**
 * Service-interval helpers (FR-13/14, AD-5): defaults, seeding, display and
 * ordering. The TS constant `DEFAULT_SERVICE_INTERVALS` is the only source of
 * defaults; the migration seeds nothing.
 */

type IntervalValues = Pick<ServiceInterval, "intervalKm" | "intervalMonths">;

/** "8,000 km / 6 mo", "8,000 km" or "6 mo" (UX §1). */
export function formatIntervalSummary(interval: IntervalValues): string {
  const parts: string[] = [];
  if (interval.intervalKm !== null) parts.push(formatKm(interval.intervalKm));
  if (interval.intervalMonths !== null) parts.push(`${interval.intervalMonths} mo`);
  return parts.join(" / ");
}

/** The shipped default for `serviceKey`, or null when the key has none. */
export function getDefaultInterval(serviceKey: string): DefaultServiceInterval | null {
  return DEFAULT_SERVICE_INTERVALS.find((d) => d.serviceKey === serviceKey) ?? null;
}

/**
 * Defaults a vehicle has no row for. Seeding inserts exactly these with
 * `ON CONFLICT (vehicle_id, service_key) DO NOTHING`, so it is idempotent and
 * never overwrites an edit.
 */
export function missingDefaultIntervals(existingKeys: Iterable<string>): DefaultServiceInterval[] {
  const have = new Set(existingKeys);
  return DEFAULT_SERVICE_INTERVALS.filter((d) => !have.has(d.serviceKey));
}

/** Catalog services without an interval row, in catalog order ("Add interval"). */
export function addableServices(existingKeys: Iterable<string>): { key: string; label: string }[] {
  const have = new Set(existingKeys);
  return SERVICE_CATALOG.filter((entry) => !have.has(entry.key)).map((entry) => ({
    key: entry.key,
    label: entry.label,
  }));
}

/** True when the key has a default and the interval's km/months differ from it ("Reset to default" is offered). */
export function differsFromDefault(interval: ServiceInterval): boolean {
  const def = getDefaultInterval(interval.serviceKey);
  if (!def) return false;
  return def.intervalKm !== interval.intervalKm || def.intervalMonths !== interval.intervalMonths;
}

/**
 * "Next due after last service: 61,350 km + 8,000 km = 69,350 km or Jun 4, 2027"
 * (UX §6.3). null with no record or no dimension.
 */
export function nextDuePreview(interval: IntervalValues, lastDone: DoneRecord | null): string | null {
  if (!lastDone) return null;
  const parts: string[] = [];
  if (interval.intervalKm !== null) {
    parts.push(
      `${formatKm(lastDone.odometerKm)} + ${formatKm(interval.intervalKm)} = ${formatKm(
        lastDone.odometerKm + interval.intervalKm
      )}`
    );
  }
  if (interval.intervalMonths !== null) {
    parts.push(formatCalendarDate(addMonths(lastDone.performedOn, interval.intervalMonths)));
  }
  return parts.length > 0 ? `Next due after last service: ${parts.join(" or ")}` : null;
}

/** Where a status row leads: the log filtered by its Service Type, or Tires for rotation. */
export function statusRowHref(serviceKey: string): string {
  const entry = SERVICE_CATALOG.find((e) => e.key === serviceKey);
  if (entry?.source === "rotations") return "/vehicle/tires";
  const type = deriveServiceType(serviceKey);
  return type ? `/vehicle/log?type=${type}` : "/vehicle/log";
}

export interface IntervalEditorRow {
  interval: ServiceInterval;
  /** Status for an enabled interval; null while disabled (excluded from status). */
  status: ServiceStatusRow | null;
}

function catalogIndex(key: string): number {
  const index = SERVICE_CATALOG.findIndex((entry) => entry.key === key);
  return index === -1 ? SERVICE_CATALOG.length : index;
}

/**
 * Rows for the intervals screen: enabled intervals worst-first (the order of
 * `buildServiceStatusRows`), then disabled ones muted at the end in catalog order.
 */
export function buildEditorRows(
  intervals: readonly ServiceInterval[],
  statusRows: readonly ServiceStatusRow[]
): IntervalEditorRow[] {
  const enabled: IntervalEditorRow[] = statusRows.map((status) => ({
    interval: status.interval,
    status,
  }));
  const shown = new Set(statusRows.map((row) => row.interval.id));
  const disabled: IntervalEditorRow[] = intervals
    .filter((interval) => !shown.has(interval.id))
    .sort((a, b) => catalogIndex(a.serviceKey) - catalogIndex(b.serviceKey))
    .map((interval) => ({ interval, status: null }));
  return [...enabled, ...disabled];
}
