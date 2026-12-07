import { serviceLabel } from "./catalog";
import { isValidIsoDate } from "./dates";
import { formatCalendarDate, formatKm } from "./format";
import { isIssueStatus } from "./issues";
import { partCategoryLabel } from "./parts";
import { ROTATION_PATTERN_LABELS, TIRE_SEASON_LABELS } from "./tires";
import type { HistoryEvent, HistoryEventType, IssueStatus } from "./types";
import { parseKm } from "./validation";

/**
 * Unified History (FR-24, FR-25, AD-10). The `vehicle_history` view stores raw
 * facts; labels, one-line summaries, tap-through links, month grouping, filter
 * parsing and search highlighting all live here, pure and tested.
 */

/** Items per page ("Load more" adds another page; FR-24). */
export const HISTORY_PAGE_SIZE = 50;
/** Highest `?page=` honoured (bounds the query a URL can request). */
export const MAX_HISTORY_PAGE = 100;
/** Longest search text accepted. */
export const MAX_SEARCH_LENGTH = 200;

/** The record-type chips of the filter sheet (UX §7). "Tire swap" is both tire events. */
export type HistoryTypeFilter = "maintenance" | "rotation" | "tire" | "part" | "issue";

export const HISTORY_TYPE_FILTERS: readonly {
  value: HistoryTypeFilter;
  label: string;
  events: readonly HistoryEventType[];
}[] = [
  { value: "maintenance", label: "Maintenance", events: ["maintenance"] },
  { value: "rotation", label: "Rotation", events: ["rotation"] },
  { value: "tire", label: "Tire swap", events: ["tire_installed", "tire_removed"] },
  { value: "part", label: "Part", events: ["part_installed"] },
  { value: "issue", label: "Issue", events: ["issue"] },
];

function isHistoryType(value: string): value is HistoryTypeFilter {
  return HISTORY_TYPE_FILTERS.some((t) => t.value === value);
}

/** Which chip an event belongs to. */
export function historyTypeOf(eventType: HistoryEventType): HistoryTypeFilter {
  return (
    HISTORY_TYPE_FILTERS.find((t) => t.events.includes(eventType))?.value ?? "maintenance"
  );
}

export interface HistoryFilter {
  /** Free-text search; "" = none. */
  q: string;
  /** Selected type chips; [] = every type. */
  types: HistoryTypeFilter[];
  /** Inclusive `YYYY-MM-DD` bounds. */
  from: string | null;
  to: string | null;
  /** Inclusive odometer bounds in km. */
  minKm: number | null;
  maxKm: number | null;
}

export const EMPTY_HISTORY_FILTER: HistoryFilter = {
  q: "",
  types: [],
  from: null,
  to: null,
  minKm: null,
  maxKm: null,
};

export function isFilterActive(filter: HistoryFilter): boolean {
  return (
    filter.q !== "" ||
    filter.types.length > 0 ||
    filter.from !== null ||
    filter.to !== null ||
    filter.minKm !== null ||
    filter.maxKm !== null
  );
}

/** The badge on the Filters button: sheet filters by group (type, dates, odometer); the search box is visible on its own. */
export function activeFilterCount(filter: HistoryFilter): number {
  return (
    (filter.types.length > 0 ? 1 : 0) +
    (filter.from !== null || filter.to !== null ? 1 : 0) +
    (filter.minKm !== null || filter.maxKm !== null ? 1 : 0)
  );
}

/** The `event_type` values to match, or null for no type filter. Keeps the chips' order. */
export function historyEventTypes(types: readonly HistoryTypeFilter[]): HistoryEventType[] | null {
  if (types.length === 0) return null;
  return types.flatMap((type) => [
    ...(HISTORY_TYPE_FILTERS.find((t) => t.value === type)?.events ?? []),
  ]);
}

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parseDate(raw: string): string | null {
  const text = raw.trim();
  return isValidIsoDate(text) ? text : null;
}

function parseOptionalKm(raw: string): number | null {
  if (raw.trim() === "") return null;
  const parsed = parseKm(raw);
  return parsed.ok ? parsed.value : null;
}

/**
 * `searchParams` -> filter + page. Unknown or malformed values are ignored; a
 * reversed date or odometer range is swapped rather than returning nothing.
 */
export function parseHistoryParams(params: RawParams): { filter: HistoryFilter; page: number } {
  const q = first(params.q).trim().slice(0, MAX_SEARCH_LENGTH).trim();

  const types: HistoryTypeFilter[] = [];
  for (const part of first(params.type).split(",")) {
    const value = part.trim();
    if (isHistoryType(value) && !types.includes(value)) types.push(value);
  }

  let from = parseDate(first(params.from));
  let to = parseDate(first(params.to));
  if (from !== null && to !== null && from > to) [from, to] = [to, from];

  let minKm = parseOptionalKm(first(params.min));
  let maxKm = parseOptionalKm(first(params.max));
  if (minKm !== null && maxKm !== null && minKm > maxKm) [minKm, maxKm] = [maxKm, minKm];

  const pageText = first(params.page).trim();
  const pageNumber = /^\d+$/.test(pageText) ? Number(pageText) : 1;
  const page = Math.min(MAX_HISTORY_PAGE, Math.max(1, pageNumber));

  return { filter: { q, types, from, to, minKm, maxKm }, page };
}

/** The History URL for a filter (and page); the bare path when nothing is set. */
export function historyHref(filter: HistoryFilter, page = 1): string {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.types.length > 0) params.set("type", filter.types.join(","));
  if (filter.from) params.set("from", filter.from);
  if (filter.to) params.set("to", filter.to);
  if (filter.minKm !== null) params.set("min", String(filter.minKm));
  if (filter.maxKm !== null) params.set("max", String(filter.maxKm));
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/vehicle/history?${query}` : "/vehicle/history";
}

export interface FilterChip {
  key: string;
  label: string;
  /** The History URL with just this filter removed. */
  removeHref: string;
}

/** One removable chip per active filter (UX §7), so the user sees why the list is short. */
export function activeFilterChips(filter: HistoryFilter): FilterChip[] {
  const chips: FilterChip[] = [];
  const without = (change: Partial<HistoryFilter>) => historyHref({ ...filter, ...change });

  if (filter.q) chips.push({ key: "q", label: `“${filter.q}”`, removeHref: without({ q: "" }) });
  for (const type of filter.types) {
    chips.push({
      key: `type:${type}`,
      label: HISTORY_TYPE_FILTERS.find((t) => t.value === type)?.label ?? type,
      removeHref: without({ types: filter.types.filter((t) => t !== type) }),
    });
  }
  if (filter.from) {
    chips.push({
      key: "from",
      label: `From ${formatCalendarDate(filter.from)}`,
      removeHref: without({ from: null }),
    });
  }
  if (filter.to) {
    chips.push({
      key: "to",
      label: `To ${formatCalendarDate(filter.to)}`,
      removeHref: without({ to: null }),
    });
  }
  if (filter.minKm !== null) {
    chips.push({
      key: "min",
      label: `From ${formatKm(filter.minKm)}`,
      removeHref: without({ minKm: null }),
    });
  }
  if (filter.maxKm !== null) {
    chips.push({
      key: "max",
      label: `To ${formatKm(filter.maxKm)}`,
      removeHref: without({ maxKm: null }),
    });
  }
  return chips;
}

/**
 * Escapes `\`, `%` and `_` so user text is matched literally by `ILIKE`
 * (AD-10; backslash is Postgres' default LIKE escape character).
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

/**
 * The `ILIKE` pattern for a search: contains-match on the escaped, trimmed
 * text, or null when blank. PostgREST treats `*` in a pattern as `%`, so a
 * literal `*` is demoted to a single-character wildcard (`_`) after escaping.
 */
export function likePattern(query: string): string | null {
  const text = query.trim();
  if (text === "") return null;
  return `%${escapeLike(text).replace(/\*/g, "_")}%`;
}

export interface EventDescription {
  /** "Maintenance", "Tire swap", ... */
  typeLabel: string;
  iconKey: HistoryTypeFilter;
  /** The one-line summary (the highlight target). */
  summary: string;
  /** Second line (notes, vendor, size, DTCs, symptoms), or null. */
  secondary: string | null;
  /** "Dec 4, 2026 · 61,350 km"; the odometer is omitted when there is none. */
  meta: string;
  /** Issue status for the chip; null for other event types. */
  status: IssueStatus | null;
}

function nonEmpty(text: string | null): string | null {
  return text !== null && text.trim() !== "" ? text : null;
}

/** Row copy for the timeline: type, one-line summary, second line and meta (UX §7). */
export function describeEvent(event: HistoryEvent): EventDescription {
  const iconKey = historyTypeOf(event.eventType);
  const typeLabel = HISTORY_TYPE_FILTERS.find((t) => t.value === iconKey)?.label ?? "Event";
  const meta =
    event.odometerKm === null
      ? formatCalendarDate(event.occurredOn)
      : `${formatCalendarDate(event.occurredOn)} · ${formatKm(event.odometerKm)}`;
  const base = { typeLabel, iconKey, meta, status: null as IssueStatus | null };
  const detail = nonEmpty(event.detail);

  switch (event.eventType) {
    case "maintenance":
      return {
        ...base,
        summary: event.subtypeKey ? serviceLabel(event.subtypeKey) : "Maintenance entry",
        secondary: detail,
      };
    case "rotation": {
      const pattern = event.subtypeKey
        ? ((ROTATION_PATTERN_LABELS as Record<string, string>)[event.subtypeKey] ?? event.subtypeKey)
        : null;
      return {
        ...base,
        summary: pattern ? `Tire rotation — ${pattern}` : "Tire rotation",
        secondary: detail,
      };
    }
    case "tire_installed":
    case "tire_removed": {
      const verb = event.eventType === "tire_installed" ? "installed" : "removed";
      const season = event.subtypeKey
        ? ((TIRE_SEASON_LABELS as Record<string, string>)[event.subtypeKey] ?? null)
        : null;
      const secondary = [season, detail].filter(Boolean).join(" · ");
      return {
        ...base,
        summary: `${event.title ?? "Tire set"} ${verb}`,
        secondary: secondary || null,
      };
    }
    case "part_installed": {
      const category = event.subtypeKey ? partCategoryLabel(event.subtypeKey) : null;
      const summary =
        category && event.title ? `${category} — ${event.title}` : (event.title ?? category ?? "Part");
      return { ...base, summary, secondary: detail };
    }
    case "issue":
      return {
        ...base,
        summary: event.title ?? "Issue",
        secondary: detail,
        status: isIssueStatus(event.subtypeKey) ? event.subtypeKey : null,
      };
  }
}

/** Where tapping an event goes (AD-10): the source record; tire events open their set. */
export function eventHref(event: Pick<HistoryEvent, "eventType" | "sourceId">): string {
  switch (event.eventType) {
    case "maintenance":
      return `/vehicle/log/${event.sourceId}`;
    case "part_installed":
      return `/vehicle/parts/${event.sourceId}`;
    case "issue":
      return `/vehicle/issues/${event.sourceId}`;
    case "tire_installed":
    case "tire_removed":
      return `/vehicle/tires/${event.sourceId}`;
    case "rotation":
      // Rotations have no page of their own; they are listed on the Tires screen.
      return "/vehicle/tires";
  }
}

export interface MonthGroup {
  /** `YYYY-MM` */
  key: string;
  /** "December 2026" */
  label: string;
  events: HistoryEvent[];
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Groups an already-sorted (newest first) list into consecutive months (UX §7 sticky subheaders). */
export function groupByMonth(events: readonly HistoryEvent[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const event of events) {
    const key = event.occurredOn.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.events.push(event);
      continue;
    }
    const monthIndex = Number(key.slice(5, 7)) - 1;
    groups.push({
      key,
      label: `${MONTH_NAMES[monthIndex] ?? key.slice(5, 7)} ${key.slice(0, 4)}`,
      events: [event],
    });
  }
  return groups;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Splits `text` into plain and matching parts for `<mark>` (UX §7). Matching is
 * a case-insensitive, literal contains of the whole trimmed query; the segments
 * always join back to the original text.
 */
export function highlightSegments(text: string, query: string): HighlightSegment[] {
  if (text === "") return [];
  const needle = query.trim();
  if (needle === "") return [{ text, match: false }];

  const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const found of text.matchAll(pattern)) {
    const start = found.index ?? 0;
    if (start > cursor) segments.push({ text: text.slice(cursor, start), match: false });
    segments.push({ text: found[0], match: true });
    cursor = start + found[0].length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}

/** "12 results" / "1 result" for the live region and the sheet button. */
export function resultCountText(count: number): string {
  return `${count.toLocaleString("en-CA")} ${count === 1 ? "result" : "results"}`;
}
