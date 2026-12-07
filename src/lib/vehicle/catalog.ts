import type { MaintenanceType } from "./types";

/**
 * Single definition of service keys, types, credits, default intervals and
 * status thresholds (AD-5). Nothing else in the app lists subtypes.
 */

/** Display order of the six Service Types (UX §6.1). */
export const MAINTENANCE_TYPES: readonly MaintenanceType[] = [
  "oil_change",
  "brakes",
  "fluids",
  "inspection",
  "repair",
  "other",
];

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  oil_change: "Oil change",
  brakes: "Brakes",
  fluids: "Fluids",
  inspection: "Inspection",
  repair: "Repair",
  other: "Other",
};

export function isMaintenanceType(value: unknown): value is MaintenanceType {
  return typeof value === "string" && (MAINTENANCE_TYPES as readonly string[]).includes(value);
}

/** "Due soon" thresholds (AD-6): 10% of the km interval, or 30 days. Used by Epic 4. */
export const DUE_SOON_KM_FRACTION = 0.1;
export const DUE_SOON_DAYS = 30;

export interface ServiceCatalogEntry {
  key: string;
  label: string;
  /** null = not loggable as a Maintenance Entry (tire_rotation has its own record). */
  type: MaintenanceType | null;
  /** Where "last done" comes from. */
  source: "maintenance" | "rotations";
  /** Other keys whose intervals this key also satisfies. */
  credits?: readonly string[];
  /** Default interval; the TS constant is the only source of defaults (AD-5). */
  defaultKm?: number;
  defaultMonths?: number;
}

export const SERVICE_CATALOG: readonly ServiceCatalogEntry[] = [
  { key: "oil_change", label: "Oil & filter", type: "oil_change", source: "maintenance", defaultKm: 8000, defaultMonths: 6 },
  { key: "tire_rotation", label: "Tire rotation", type: null, source: "rotations", defaultKm: 8000, defaultMonths: 6 },
  { key: "brake_inspection", label: "Brake inspection", type: "brakes", source: "maintenance", defaultKm: 16000, defaultMonths: 12 },
  { key: "brake_pads", label: "Brake pads", type: "brakes", source: "maintenance", credits: ["brake_inspection"] },
  { key: "brake_rotors", label: "Brake rotors", type: "brakes", source: "maintenance", credits: ["brake_inspection"] },
  { key: "brake_fluid", label: "Brake fluid", type: "fluids", source: "maintenance", defaultKm: 60000, defaultMonths: 36 },
  { key: "transmission_fluid", label: "Transmission fluid", type: "fluids", source: "maintenance", defaultKm: 100000, defaultMonths: 60 },
  { key: "coolant", label: "Coolant", type: "fluids", source: "maintenance", defaultKm: 120000, defaultMonths: 60 },
  { key: "other_fluid", label: "Other fluid", type: "fluids", source: "maintenance" },
  { key: "general_inspection", label: "General inspection", type: "inspection", source: "maintenance", defaultKm: 20000, defaultMonths: 12 },
  { key: "battery_check", label: "Battery check", type: "inspection", source: "maintenance", defaultMonths: 24 },
  { key: "cabin_air_filter", label: "Cabin air filter", type: "other", source: "maintenance", defaultKm: 20000, defaultMonths: 12 },
  { key: "engine_air_filter", label: "Engine air filter", type: "other", source: "maintenance", defaultKm: 40000, defaultMonths: 24 },
  { key: "wiper_blades", label: "Wiper blades", type: "other", source: "maintenance", defaultMonths: 12 },
  { key: "spark_plugs", label: "Spark plugs", type: "other", source: "maintenance", defaultKm: 100000, defaultMonths: 72 },
  { key: "repair", label: "Repair", type: "repair", source: "maintenance" },
  { key: "other", label: "Other", type: "other", source: "maintenance" },
];

export interface DefaultServiceInterval {
  serviceKey: string;
  intervalKm: number | null;
  intervalMonths: number | null;
}

/** The 12 catalog keys that ship with a default interval. */
export const DEFAULT_SERVICE_INTERVALS: readonly DefaultServiceInterval[] = SERVICE_CATALOG.filter(
  (entry) => entry.defaultKm !== undefined || entry.defaultMonths !== undefined
).map((entry) => ({
  serviceKey: entry.key,
  intervalKm: entry.defaultKm ?? null,
  intervalMonths: entry.defaultMonths ?? null,
}));

const BY_KEY: ReadonlyMap<string, ServiceCatalogEntry> = new Map(
  SERVICE_CATALOG.map((entry) => [entry.key, entry])
);

export function getCatalogEntry(key: string): ServiceCatalogEntry | null {
  return BY_KEY.get(key) ?? null;
}

/**
 * The Service Type for a key, derived by the catalog (the client never supplies
 * the type). null for unknown keys and for keys that are not maintenance
 * entries (tire_rotation).
 */
export function deriveServiceType(key: string): MaintenanceType | null {
  return BY_KEY.get(key)?.type ?? null;
}

/** True when `key` may be stored as a Maintenance Entry. */
export function isLoggableServiceKey(key: string): boolean {
  return deriveServiceType(key) !== null;
}

/** Catalog label, or the raw key for a key no longer in the catalog. */
export function serviceLabel(key: string): string {
  return BY_KEY.get(key)?.label ?? key;
}

/**
 * Keys whose records count as "done" for `key`: the key itself plus every key
 * that credits it (e.g. brake_pads credits brake_inspection).
 */
export function keysSatisfying(key: string): string[] {
  const credited = SERVICE_CATALOG.filter((entry) => entry.credits?.includes(key)).map(
    (entry) => entry.key
  );
  return [key, ...credited];
}

export interface ServiceChipGroup {
  type: MaintenanceType;
  label: string;
  services: { key: string; label: string }[];
}

/** Loggable services grouped by Service Type, in display order (chips in the form). */
export function serviceChipGroups(): ServiceChipGroup[] {
  return MAINTENANCE_TYPES.map((type) => ({
    type,
    label: MAINTENANCE_TYPE_LABELS[type],
    services: SERVICE_CATALOG.filter((entry) => entry.type === type).map((entry) => ({
      key: entry.key,
      label: entry.label,
    })),
  })).filter((group) => group.services.length > 0);
}
