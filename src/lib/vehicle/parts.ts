import { serviceLabel } from "./catalog";
import { formatCalendarDate, formatKm } from "./format";
import type { MaintenanceEntry, Part } from "./types";

/**
 * Parts: categories, the replacement chain and per-part lifetime (AD-8). Pure:
 * `buildPartChain()` and `partLifetimeKm()` are the only chain/lifetime logic,
 * shared by the list, the detail page and the dashboard.
 */

/** Common categories (UX §6.4), in display order. Validated in the action, not by a DB CHECK. */
export const PART_CATEGORIES: readonly string[] = [
  "battery",
  "brakes",
  "filter",
  "tire_hardware",
  "lighting",
  "wipers",
  "belts",
  "fluids",
  "other",
];

export const PART_CATEGORY_LABELS: Record<string, string> = {
  battery: "Battery",
  brakes: "Brakes",
  filter: "Filter",
  tire_hardware: "Tire hardware",
  lighting: "Lighting",
  wipers: "Wipers",
  belts: "Belts",
  fluids: "Fluids",
  other: "Other",
};

export function isPartCategory(value: unknown): value is string {
  return typeof value === "string" && PART_CATEGORIES.includes(value);
}

/** Label for a category key, or the raw key for one no longer in the list. */
export function partCategoryLabel(key: string): string {
  return PART_CATEGORY_LABELS[key] ?? key;
}

/** "Brand Model" (model is optional). */
export function partLabel(part: Pick<Part, "brand" | "model">): string {
  return part.model ? `${part.brand} ${part.model}` : part.brand;
}

/**
 * Distance a part covered. A replaced part: replaced minus installed odometer.
 * An installed part: `currentKm` minus installed odometer ("so far"), null when
 * `currentKm` is not given. null whenever a needed odometer is missing (parts'
 * odometers are optional, AD-4). Never negative.
 */
export function partLifetimeKm(
  part: Pick<Part, "status" | "installedOdometerKm" | "replacedOdometerKm">,
  currentKm?: number
): number | null {
  if (part.installedOdometerKm === null) return null;
  const end = part.status === "replaced" ? part.replacedOdometerKm : (currentKm ?? null);
  if (end === null) return null;
  return Math.max(0, end - part.installedOdometerKm);
}

export interface PartChainNode {
  part: Part;
  /** From `partLifetimeKm`; for the newest installed node this is "so far". */
  lifetimeKm: number | null;
  /** True while the part is still installed (lifetime is "so far"). */
  ongoing: boolean;
  /** The part the chain was requested for (`aria-current`). */
  isCurrent: boolean;
}

/**
 * The whole replacement chain containing `partId`, oldest to newest (FR-17).
 * Each part is replaced at most once, so the chain is a straight line; walking
 * is guarded against corrupt cycles. Returns [] for an unknown part.
 */
export function buildPartChain(
  parts: readonly Part[],
  partId: string,
  currentKm: number
): PartChainNode[] {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const target = byId.get(partId);
  if (!target) return [];

  const successorOf = new Map<string, Part>();
  for (const part of parts) {
    if (part.replacesPartId && !successorOf.has(part.replacesPartId)) {
      successorOf.set(part.replacesPartId, part);
    }
  }

  // Back to the oldest part.
  const seen = new Set<string>([target.id]);
  let root = target;
  while (root.replacesPartId) {
    const previous = byId.get(root.replacesPartId);
    if (!previous || seen.has(previous.id)) break;
    seen.add(previous.id);
    root = previous;
  }

  // Forward to the newest.
  const chain: PartChainNode[] = [];
  const visited = new Set<string>();
  let node: Part | undefined = root;
  while (node && !visited.has(node.id)) {
    visited.add(node.id);
    chain.push({
      part: node,
      lifetimeKm: partLifetimeKm(node, currentKm),
      ongoing: node.status === "installed",
      isCurrent: node.id === target.id,
    });
    node = successorOf.get(node.id);
  }
  return chain;
}

export type PartStatusFilter = "installed" | "replaced" | "all";

export interface PartsFilter {
  status: PartStatusFilter;
  /** A category key, or null for every category. */
  category: string | null;
}

/** `?status=` / `?category=` -> filter. Defaults to Installed; unknown values are ignored (UX §6.4). */
export function parsePartsFilter(
  status: string | null | undefined,
  category: string | null | undefined
): PartsFilter {
  return {
    status: status === "replaced" || status === "all" ? status : "installed",
    category: isPartCategory(category) ? category : null,
  };
}

/** Applies the list filter; keeps input order. */
export function filterParts(parts: readonly Part[], filter: PartsFilter): Part[] {
  return parts.filter(
    (part) =>
      (filter.status === "all" || part.status === filter.status) &&
      (filter.category === null || part.category === filter.category)
  );
}

export type PartBoundsCheck =
  | { ok: true }
  | { ok: false; field: "installed_on" | "odometer"; error: string };

/**
 * A part's install date/odometer must stay consistent with its chain: not
 * before the part it replaces, not after the moment it was itself replaced
 * (the RPC and DB CHECKs enforce the same; this gives a friendly message).
 * Odometer comparisons only apply when both readings exist.
 */
export function checkPartInstallBounds(
  proposed: { installedOn: string; installedOdometerKm: number | null },
  bounds: {
    predecessor: { installedOn: string; installedOdometerKm: number | null } | null;
    replacedOn: string | null;
    replacedOdometerKm: number | null;
  }
): PartBoundsCheck {
  const { predecessor } = bounds;
  if (predecessor && proposed.installedOn < predecessor.installedOn) {
    return {
      ok: false,
      field: "installed_on",
      error: `Can't be before the part it replaces (installed ${formatCalendarDate(predecessor.installedOn)}).`,
    };
  }
  if (bounds.replacedOn !== null && proposed.installedOn > bounds.replacedOn) {
    return {
      ok: false,
      field: "installed_on",
      error: `Can't be after this part was replaced (${formatCalendarDate(bounds.replacedOn)}).`,
    };
  }
  if (
    predecessor &&
    proposed.installedOdometerKm !== null &&
    predecessor.installedOdometerKm !== null &&
    proposed.installedOdometerKm < predecessor.installedOdometerKm
  ) {
    return {
      ok: false,
      field: "odometer",
      error: `Can't be lower than the part it replaces (${formatKm(predecessor.installedOdometerKm)}).`,
    };
  }
  if (
    bounds.replacedOdometerKm !== null &&
    proposed.installedOdometerKm !== null &&
    proposed.installedOdometerKm > bounds.replacedOdometerKm
  ) {
    return {
      ok: false,
      field: "odometer",
      error: `Can't be higher than when this part was replaced (${formatKm(bounds.replacedOdometerKm)}).`,
    };
  }
  return { ok: true };
}

const RPC_MESSAGES: readonly [code: string, message: string][] = [
  ["PART_ALREADY_REPLACED", "That part has already been replaced."],
  ["PART_DATE_EARLIER", "The date can't be before the date the old part was installed."],
  ["PART_ODO_LOWER", "The odometer can't be lower than the one the old part was installed at."],
  ["PART_ENTRY_NOT_FOUND", "That maintenance entry wasn't found. Pick another or leave it blank."],
  ["PART_NOT_FOUND", "Part not found."],
];

/**
 * Friendly text for the named exceptions raised by `vehicle_replace_part`
 * (matched anywhere in the database message); null for anything else.
 */
export function partRpcErrorMessage(message: string | null | undefined): string | null {
  if (!message) return null;
  return RPC_MESSAGES.find(([code]) => message.includes(code))?.[1] ?? null;
}

/** Option text for the "link to a maintenance entry" select: "Dec 4, 2026 · Oil & filter · 61,350 km". */
export function maintenanceLinkLabel(
  entry: Pick<MaintenanceEntry, "performedOn" | "serviceKey" | "odometerKm">
): string {
  return `${formatCalendarDate(entry.performedOn)} · ${serviceLabel(entry.serviceKey)} · ${formatKm(entry.odometerKm)}`;
}
