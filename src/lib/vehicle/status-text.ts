import { formatCalendarDate, formatKm } from "./format";
import type { ServiceStatusResult, StatusSummary } from "./service-status";
import type { DoneRecord, ServiceStatus } from "./types";

/**
 * Plain-words copy for maintenance status (UX §3, §5). Pure: the dashboard,
 * the intervals screen and any future status surface read the same strings.
 */

const STATUS_LABELS: Record<ServiceStatus, string> = {
  ok: "OK",
  due_soon: "Due soon",
  overdue: "Overdue",
  no_record: "No record",
};

export function statusLabel(status: ServiceStatus): string {
  return STATUS_LABELS[status];
}

/** Overall banner copy: "All good" / "1 due soon" / "2 overdue · 1 due soon" / "No service history yet". */
export function bannerCopy(summary: StatusSummary): string {
  if (summary.overall === "no_record") return "No service history yet";
  const parts: string[] = [];
  if (summary.overdue > 0) parts.push(`${summary.overdue} overdue`);
  if (summary.dueSoon > 0) parts.push(`${summary.dueSoon} due soon`);
  return parts.length > 0 ? parts.join(" · ") : "All good";
}

function days(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/**
 * Why an interval has its status. `primary` is the binding constraint (the one
 * that trips first): "Due in 650 km", "Overdue by 12 days". `secondary` is the
 * other dimension, shown muted: "or Jan 12, 2027" / "or at 69,350 km"; when the
 * item is overdue it reads "Due Jan 12, 2027" instead, since "or" would imply
 * a choice. No record never claims a due state.
 */
export function describeStatus(result: ServiceStatusResult): {
  primary: string;
  secondary: string | null;
} {
  if (result.status === "no_record" || result.bindingBy === null) {
    return { primary: "Not logged yet", secondary: null };
  }
  const overdue = result.status === "overdue";

  let primary: string;
  let secondary: string | null = null;

  if (result.bindingBy === "km" && result.remainingKm !== null) {
    const left = result.remainingKm;
    primary =
      left > 0 ? `Due in ${formatKm(left)}` : left === 0 ? "Due now" : `Overdue by ${formatKm(-left)}`;
    if (result.dueOn !== null) {
      secondary = `${overdue ? "Due" : "or"} ${formatCalendarDate(result.dueOn)}`;
    }
  } else if (result.remainingDays !== null) {
    const left = result.remainingDays;
    primary =
      left > 0 ? `Due in ${days(left)}` : left === 0 ? "Due today" : `Overdue by ${days(-left)}`;
    if (result.dueKm !== null) {
      secondary = `${overdue ? "Due" : "or"} at ${formatKm(result.dueKm)}`;
    }
  } else {
    return { primary: "Not logged yet", secondary: null };
  }

  return { primary, secondary };
}

/** "Last done Jun 3, 2026 at 52,100 km" (UX §3). */
export function lastDoneLine(done: DoneRecord): string {
  return `Last done ${formatCalendarDate(done.performedOn)} at ${formatKm(done.odometerKm)}`;
}
