import { deriveServiceType, serviceLabel } from "./catalog";
import { formatKm } from "./format";
import {
  validateMaintenanceEntry,
  type MaintenanceDetails,
  type MaintenanceInput,
  type Validation,
} from "./validation";
import type { FieldErrors } from "./types";

/**
 * Logging several services in one visit. The database keeps one
 * `vehicle_maintenance` row per service_key (intervals, history and the expense
 * ledger all depend on that); this module only decides which rows to write.
 */

/** Most services one visit may log. */
export const MAX_SERVICES_PER_ENTRY = 8;
/** Most entry ids carried in `?saved=`. */
export const MAX_SAVED_IDS = MAX_SERVICES_PER_ENTRY;

export type ServiceKeysResult = { ok: true; keys: string[] } | { ok: false; error: string };

/**
 * Validates the submitted service keys: trims, drops blanks, de-duplicates
 * (first occurrence wins, order kept), requires at least one, rejects any key
 * that is not a loggable catalog service, and caps the count.
 */
export function parseServiceKeys(raw: readonly string[]): ServiceKeysResult {
  const keys: string[] = [];
  for (const item of raw) {
    const key = item.trim();
    if (key && !keys.includes(key)) keys.push(key);
  }
  if (keys.length === 0) return { ok: false, error: "Pick what was done." };
  if (keys.some((key) => deriveServiceType(key) === null)) {
    return { ok: false, error: "Pick from the listed services." };
  }
  if (keys.length > MAX_SERVICES_PER_ENTRY) {
    return {
      ok: false,
      error: `Pick up to ${MAX_SERVICES_PER_ENTRY} services per entry. Log the rest separately.`,
    };
  }
  return { ok: true, keys };
}

/**
 * Preselected services from the deep link: `?service=<key>` and/or
 * `?services=a,b`. Lenient by design: anything that is not a loggable catalog
 * key is silently dropped (the raw URL text is never rendered).
 */
export function initialServiceKeys(
  service: string | null | undefined,
  services: string | null | undefined
): string[] {
  const candidates = [service ?? "", ...(services ?? "").split(",")];
  const keys: string[] = [];
  for (const item of candidates) {
    const key = item.trim();
    if (key && !keys.includes(key) && deriveServiceType(key) !== null) keys.push(key);
  }
  return keys.slice(0, MAX_SERVICES_PER_ENTRY);
}

export interface NewMaintenanceInput extends Omit<MaintenanceInput, "serviceKey"> {
  serviceKeys: readonly string[];
}

/**
 * Validates a NEW entry that may cover several services. Every other field is
 * validated once, by `validateMaintenanceEntry`. Returns one row per key, all
 * sharing date, odometer, vendor/DIY and notes. The visit's single total cost
 * goes on the FIRST row only (the rest are null) so the ledger never counts it
 * twice.
 */
export function validateNewMaintenanceEntries(
  input: NewMaintenanceInput,
  ctx: { today: string }
): Validation<MaintenanceDetails[]> {
  const keys = parseServiceKeys(input.serviceKeys);
  const base = validateMaintenanceEntry(
    { ...input, serviceKey: keys.ok ? keys.keys[0] : "" },
    ctx
  );

  const errors: FieldErrors = base.ok ? {} : { ...base.errors };
  if (!keys.ok) errors.service_key = keys.error;
  if (!base.ok || !keys.ok || Object.keys(errors).length > 0) return { ok: false, errors };

  const rows: MaintenanceDetails[] = [];
  for (const [index, key] of keys.keys.entries()) {
    const serviceType = deriveServiceType(key);
    if (!serviceType) return { ok: false, errors: { service_key: "Pick from the listed services." } };
    rows.push({
      ...base.value,
      serviceKey: key,
      serviceType,
      costCad: index === 0 ? base.value.costCad : null,
    });
  }
  return { ok: true, value: rows };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Entry ids from `?saved=<id>[,<id>…]`. Only real uuids survive (de-duplicated,
 * capped), so nothing else from the URL is ever queried or rendered.
 */
export function parseSavedIds(raw: string | null | undefined): string[] {
  const ids: string[] = [];
  for (const item of (raw ?? "").split(",")) {
    const id = item.trim();
    if (UUID_PATTERN.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, MAX_SAVED_IDS);
}

/**
 * Success message: "Saved · Brake pads at 61,350 km" for one entry,
 * "Saved 2 entries · Brake pads, Brake rotors at 61,350 km" for several.
 * Empty string when there is nothing to describe.
 */
export function describeSavedEntries(
  entries: readonly { serviceKey: string; odometerKm: number }[]
): string {
  if (entries.length === 0) return "";
  const labels = entries.map((entry) => serviceLabel(entry.serviceKey)).join(", ");
  const at = formatKm(entries[0].odometerKm);
  return entries.length === 1
    ? `Saved · ${labels} at ${at}`
    : `Saved ${entries.length} entries · ${labels} at ${at}`;
}
