import { formatCalendarDate } from "./format";
import { partLabel } from "./parts";
import type { Issue, IssueDtc, IssueStatus, Part } from "./types";

/**
 * Issues (FR-21..FR-23, AD-11): statuses, list filters, the dated "Add note"
 * helper and the small pieces of the resolve flow. Pure; the DTC and issue
 * validation lives in validation.ts with the other input parsing.
 */

export const ISSUE_STATUSES: readonly IssueStatus[] = ["open", "diagnosing", "resolved"];

const STATUS_LABELS: Record<IssueStatus, string> = {
  open: "Open",
  diagnosing: "Diagnosing",
  resolved: "Resolved",
};

export function isIssueStatus(value: unknown): value is IssueStatus {
  return typeof value === "string" && (ISSUE_STATUSES as readonly string[]).includes(value);
}

export function issueStatusLabel(status: IssueStatus): string {
  return STATUS_LABELS[status];
}

/** List filter (UX §6.6): "Active" = Open + Diagnosing, the default. */
export type IssueStatusFilter = "active" | "open" | "diagnosing" | "resolved" | "all";

export const ISSUE_FILTERS: readonly { value: IssueStatusFilter; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "open", label: "Open" },
  { value: "diagnosing", label: "Diagnosing" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All" },
];

/** `?status=` -> filter; unknown or missing values fall back to Active. */
export function parseIssueFilter(raw: string | null | undefined): IssueStatusFilter {
  return ISSUE_FILTERS.find((f) => f.value === raw)?.value ?? "active";
}

/** Applies the list filter; keeps input order. Resolved issues stay reachable (UX §6.6). */
export function filterIssues(issues: readonly Issue[], filter: IssueStatusFilter): Issue[] {
  return issues.filter((issue) => {
    switch (filter) {
      case "all":
        return true;
      case "active":
        return issue.status !== "resolved";
      default:
        return issue.status === filter;
    }
  });
}

/** Unresolved (open or diagnosing) issues: the dashboard's "open issues" count (FR-4). */
export function countOpenIssues(issues: readonly Pick<Issue, "status">[]): number {
  return issues.filter((issue) => issue.status !== "resolved").length;
}

/** The first three codes as list mini-chips plus how many more there are ("+2"). */
export function issueDtcSummary(dtcs: readonly IssueDtc[]): { shown: string[]; more: number } {
  return { shown: dtcs.slice(0, 3).map((d) => d.code), more: Math.max(0, dtcs.length - 3) };
}

/**
 * Appends a dated line to the troubleshooting notes (UX §6.6): "2026-12-05:
 * text". Existing notes are kept verbatim above it, so several days of notes
 * stay in order; blank existing notes start fresh.
 */
export function appendNote(existing: string | null, note: string, today: string): string {
  const line = `${today}: ${note.trim()}`;
  const base = (existing ?? "").trimEnd();
  return base.trim() === "" ? line : `${base}\n${line}`;
}

/** Value of the resolve form's "linked fix" select: `maintenance:<uuid>` or `part:<uuid>`. */
export function fixChoiceValue(kind: "maintenance" | "part", id: string): string {
  return `${kind}:${id}`;
}

/** Picker label for a part: "Dec 4, 2026 · Bosch QuietCast". */
export function partLinkLabel(part: Pick<Part, "brand" | "model" | "installedOn">): string {
  return `${formatCalendarDate(part.installedOn)} · ${partLabel(part)}`;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An issue id from a query string, or null. Only a real uuid may reach a return link. */
export function safeIssueId(raw: string | null | undefined): string | null {
  return raw && UUID_PATTERN.test(raw) ? raw : null;
}

/**
 * Where "＋ Log the repair" returns to: the resolve page, which reads
 * `?saved=<entry id>` to preselect the new entry (UX §6.6).
 */
export function issueReturnHref(issueId: string): string {
  return `/vehicle/issues/${issueId}/resolve`;
}

/**
 * What to write to `vehicle_issue_dtcs` to turn `current` into `desired`:
 * codes to delete, and rows to insert-or-update (new codes and changed
 * descriptions only).
 */
export function diffDtcs(
  current: readonly IssueDtc[],
  desired: readonly IssueDtc[]
): { remove: string[]; upsert: IssueDtc[] } {
  const currentByCode = new Map(current.map((d) => [d.code, d]));
  const desiredCodes = new Set(desired.map((d) => d.code));
  return {
    remove: current.filter((d) => !desiredCodes.has(d.code)).map((d) => d.code),
    upsert: desired.filter((d) => {
      const before = currentByCode.get(d.code);
      return !before || before.description !== d.description;
    }),
  };
}
