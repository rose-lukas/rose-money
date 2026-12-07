import { formatCalendarDate, formatKm } from "./format";
import { pickLastDone } from "./service-status";
import type {
  RotationPattern,
  TireInstallation,
  TireRotation,
  TireSeason,
  TireSet,
  TreadReading,
} from "./types";

/**
 * Tires: sets, installations and everything derived from them (AD-7).
 * Accumulated km, km since rotation and the active set are computed here once;
 * the Tires screen and the dashboard card both call these functions.
 */

export const TIRE_SEASONS: readonly TireSeason[] = ["summer", "winter", "all_season"];

export const TIRE_SEASON_LABELS: Record<TireSeason, string> = {
  summer: "Summer",
  winter: "Winter",
  all_season: "All-season",
};

export function isTireSeason(value: unknown): value is TireSeason {
  return typeof value === "string" && (TIRE_SEASONS as readonly string[]).includes(value);
}

export const ROTATION_PATTERNS: readonly RotationPattern[] = [
  "front_to_back",
  "cross",
  "side_to_side",
  "other",
];

export const ROTATION_PATTERN_LABELS: Record<RotationPattern, string> = {
  front_to_back: "Front-to-back",
  cross: "Cross",
  side_to_side: "Side-to-side",
  other: "Other",
};

export function isRotationPattern(value: unknown): value is RotationPattern {
  return typeof value === "string" && (ROTATION_PATTERNS as readonly string[]).includes(value);
}

/** Tread below this depth gets an informational note (never an alert). */
export const LOW_TREAD_MM = 3.0;

export function isLowTread(depthMm: number): boolean {
  return depthMm < LOW_TREAD_MM;
}

/** "Michelin X-Ice"; a set has no separate name, so brand + model is its label. */
export function tireSetLabel(set: { brand: string; model: string | null }): string {
  return set.model ? `${set.brand} ${set.model}` : set.brand;
}

/**
 * Distance a set has covered (FR-9). Never stored:
 * Σ max(0, (removed ?? current) − installed) over the set's installations.
 * Pass one set's installations; a set that was never installed gives 0.
 */
export function accumulatedKm(
  installations: readonly TireInstallation[],
  currentKm: number
): number {
  let total = 0;
  for (const installation of installations) {
    const end = installation.removedOdometerKm ?? currentKm;
    total += Math.max(0, end - installation.installedOdometerKm);
  }
  return total;
}

export interface ActiveTireSet {
  set: TireSet;
  /** The open installation. */
  installation: TireInstallation;
}

/** The set with the open installation (at most one per vehicle, DB-enforced), or null. */
export function activeSet(
  sets: readonly TireSet[],
  installations: readonly TireInstallation[]
): ActiveTireSet | null {
  const open = installations.find((installation) => installation.removedOn === null);
  if (!open) return null;
  const set = sets.find((candidate) => candidate.id === open.tireSetId);
  return set ? { set, installation: open } : null;
}

export interface TireSetSummary {
  set: TireSet;
  status: "on_vehicle" | "in_storage";
  accumulatedKm: number;
  /** The open installation while on the vehicle, else null. */
  installation: TireInstallation | null;
}

/** One row per set (input order kept) for the Tires screen and dashboard card. */
export function summarizeTires(
  sets: readonly TireSet[],
  installations: readonly TireInstallation[],
  currentKm: number
): TireSetSummary[] {
  return sets.map((set) => {
    const own = installations.filter((installation) => installation.tireSetId === set.id);
    const open = own.find((installation) => installation.removedOn === null) ?? null;
    return {
      set,
      status: open ? "on_vehicle" : "in_storage",
      accumulatedKm: accumulatedKm(own, currentKm),
      installation: open,
    };
  });
}

export interface TreadDelta {
  reading: TreadReading;
  /** Change from the chronologically previous reading (mm, 0.1 precision); null for the first. */
  deltaMm: number | null;
  previous: TreadReading | null;
}

function compareReadings(a: TreadReading, b: TreadReading): number {
  if (a.measuredOn !== b.measuredOn) return a.measuredOn < b.measuredOn ? -1 : 1;
  const x = Date.parse(a.createdAt);
  const y = Date.parse(b.createdAt);
  if (Number.isFinite(x) && Number.isFinite(y) && x !== y) return x - y;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Readings of one set, newest first, each with the change from the one before
 * it in time (FR-10). A decrease is a negative delta.
 */
export function treadDeltas(readings: readonly TreadReading[]): TreadDelta[] {
  const ascending = [...readings].sort(compareReadings);
  const out: TreadDelta[] = ascending.map((reading, index) => {
    const previous = index > 0 ? ascending[index - 1] : null;
    return {
      reading,
      previous,
      // Round to the 0.1 mm resolution so 7.2 - 6.5 does not show as 0.7000000000000002.
      deltaMm: previous ? Math.round((reading.depthMm - previous.depthMm) * 10) / 10 : null,
    };
  });
  return out.reverse();
}

/**
 * Km since the last rotation (FR-12). The baseline is the latest rotation for
 * the vehicle, any set, picked by the same function the service status uses so
 * the two can never disagree (AD-6). null = no rotation recorded.
 */
export function kmSinceLastRotation(
  rotations: readonly TireRotation[],
  currentKm: number
): number | null {
  const last = pickLastDone("tire_rotation", [], rotations);
  return last ? Math.max(0, currentKm - last.odometerKm) : null;
}

export type OpenInstallationCheck =
  | { ok: true }
  | { ok: false; field: "odometer" | "performed_on"; error: string };

/**
 * Swapping or removing closes the open installation, so the closing date and
 * odometer can't be earlier than the install ones (blocking, not a confirm;
 * UX §6.2). The RPC enforces the same rule.
 */
export function checkAgainstOpenInstallation(
  open: Pick<TireInstallation, "installedOn" | "installedOdometerKm"> | null,
  proposed: { on: string; odometerKm: number }
): OpenInstallationCheck {
  if (!open) return { ok: true };
  if (proposed.odometerKm < open.installedOdometerKm) {
    return {
      ok: false,
      field: "odometer",
      error: `Can't be lower than the install odometer (${formatKm(open.installedOdometerKm)}).`,
    };
  }
  if (proposed.on < open.installedOn) {
    return {
      ok: false,
      field: "performed_on",
      error: `Can't be before the install date (${formatCalendarDate(open.installedOn)}).`,
    };
  }
  return { ok: true };
}

/**
 * A new installation can't start before an earlier one ended (migration 012,
 * TIRE_OVERLAP). `closingId` is the open installation being closed by the same
 * swap; it is ignored (the swap sets its removal to the proposed values).
 */
export function checkInstallOverlap(
  installations: readonly Pick<
    TireInstallation,
    "id" | "removedOn" | "removedOdometerKm"
  >[],
  closingId: string | null,
  proposed: { on: string; odometerKm: number }
): OpenInstallationCheck {
  let lateDate: string | null = null;
  let highKm: number | null = null;
  for (const installation of installations) {
    if (installation.id === closingId) continue;
    if (installation.removedOn !== null && installation.removedOn > proposed.on) {
      if (lateDate === null || installation.removedOn > lateDate) lateDate = installation.removedOn;
    }
    if (installation.removedOdometerKm !== null && installation.removedOdometerKm > proposed.odometerKm) {
      if (highKm === null || installation.removedOdometerKm > highKm) highKm = installation.removedOdometerKm;
    }
  }
  if (lateDate !== null) {
    return {
      ok: false,
      field: "performed_on",
      error: `Can't be before a set was last removed (${formatCalendarDate(lateDate)}).`,
    };
  }
  if (highKm !== null) {
    return {
      ok: false,
      field: "odometer",
      error: `Can't be lower than the odometer a set was last removed at (${formatKm(highKm)}).`,
    };
  }
  return { ok: true };
}

const RPC_MESSAGES: readonly [code: string, message: string][] = [
  ["TIRE_ODO_LOWER", "The odometer can't be lower than the one the current set was installed at."],
  ["TIRE_DATE_EARLIER", "The date can't be before the date the current set was installed."],
  ["TIRE_SET_ARCHIVED", "That tire set is archived. Pick another set."],
  ["TIRE_ALREADY_ON", "That set is already on the vehicle."],
  ["TIRE_OTHER_ON", "Another set is already on the vehicle. Reload and swap instead."],
  ["TIRE_SET_NOT_FOUND", "Tire set not found."],
  [
    "TIRE_OVERLAP",
    "That date or odometer is earlier than when a set was last removed. Use a date and odometer after the last removal.",
  ],
];

/**
 * Friendly text for the named exceptions raised by `vehicle_install_tire_set`
 * (matched anywhere in the database message); null for anything else.
 */
export function tireRpcErrorMessage(message: string | null | undefined): string | null {
  if (!message) return null;
  return RPC_MESSAGES.find(([code]) => message.includes(code))?.[1] ?? null;
}
