import type {
  ExpenseCategory,
  HistoryEvent,
  HistoryEventType,
  Issue,
  IssueDtc,
  IssueStatus,
  LedgerRow,
  LedgerSourceType,
  MaintenanceEntry,
  MaintenanceType,
  Part,
  PartStatus,
  RotationPattern,
  ServiceInterval,
  SpendTotalRow,
  StandaloneExpense,
  TireInstallation,
  TireRotation,
  TireSeason,
  TireSet,
  TreadReading,
  Vehicle,
} from "../types";

/** Columns selected from `vehicles` everywhere (keeps rows and mapper in sync). */
export const VEHICLE_COLUMNS =
  "id, make, model, year, plate, vin, initial_odometer_km, current_odometer_km, archived_at, created_at";

export interface VehicleRow {
  id: string;
  make: string;
  model: string;
  year: number | string;
  plate: string | null;
  vin: string | null;
  initial_odometer_km: number | string;
  current_odometer_km: number | string;
  archived_at: string | null;
  created_at: string;
}

/** Row -> DTO. The only place snake_case vehicle rows become camelCase (AD, conventions). */
export function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    make: row.make,
    model: row.model,
    year: Number(row.year),
    plate: row.plate,
    vin: row.vin,
    initialOdometerKm: Number(row.initial_odometer_km),
    currentOdometerKm: Number(row.current_odometer_km),
    archivedAt: row.archived_at,
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_maintenance` everywhere. */
export const MAINTENANCE_COLUMNS =
  "id, vehicle_id, service_type, service_key, performed_on, odometer_km, cost_cad, vendor, is_diy, notes, created_at";

export interface MaintenanceRow {
  id: string;
  vehicle_id: string;
  service_type: MaintenanceType;
  service_key: string;
  performed_on: string;
  odometer_km: number | string;
  /** NUMERIC arrives as a number or a string depending on the driver; coerce. */
  cost_cad: number | string | null;
  vendor: string | null;
  is_diy: boolean;
  notes: string | null;
  created_at: string;
}

export function toMaintenanceEntry(row: MaintenanceRow): MaintenanceEntry {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    serviceType: row.service_type,
    serviceKey: row.service_key,
    performedOn: row.performed_on,
    odometerKm: Number(row.odometer_km),
    costCad: row.cost_cad === null ? null : Number(row.cost_cad),
    vendor: row.vendor,
    isDiy: row.is_diy,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_tire_sets` everywhere. */
export const TIRE_SET_COLUMNS =
  "id, vehicle_id, season, brand, model, size, purchased_on, archived_at, created_at";

export interface TireSetRow {
  id: string;
  vehicle_id: string;
  season: TireSeason;
  brand: string;
  model: string | null;
  size: string;
  purchased_on: string | null;
  archived_at: string | null;
  created_at: string;
}

export function toTireSet(row: TireSetRow): TireSet {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    season: row.season,
    brand: row.brand,
    model: row.model,
    size: row.size,
    purchasedOn: row.purchased_on,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_tire_installations` everywhere. */
export const TIRE_INSTALLATION_COLUMNS =
  "id, vehicle_id, tire_set_id, installed_on, installed_odometer_km, removed_on, removed_odometer_km, created_at";

export interface TireInstallationRow {
  id: string;
  vehicle_id: string;
  tire_set_id: string;
  installed_on: string;
  installed_odometer_km: number | string;
  removed_on: string | null;
  removed_odometer_km: number | string | null;
  created_at: string;
}

export function toTireInstallation(row: TireInstallationRow): TireInstallation {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    tireSetId: row.tire_set_id,
    installedOn: row.installed_on,
    installedOdometerKm: Number(row.installed_odometer_km),
    removedOn: row.removed_on,
    removedOdometerKm: row.removed_odometer_km === null ? null : Number(row.removed_odometer_km),
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_tire_readings` everywhere. */
export const TREAD_READING_COLUMNS = "id, tire_set_id, measured_on, depth_mm, created_at";

export interface TreadReadingRow {
  id: string;
  tire_set_id: string;
  measured_on: string;
  /** NUMERIC(3,1) arrives as a number or a string depending on the driver; coerce. */
  depth_mm: number | string;
  created_at: string;
}

export function toTreadReading(row: TreadReadingRow): TreadReading {
  return {
    id: row.id,
    tireSetId: row.tire_set_id,
    measuredOn: row.measured_on,
    depthMm: Number(row.depth_mm),
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_tire_rotations` everywhere. */
export const TIRE_ROTATION_COLUMNS =
  "id, vehicle_id, tire_set_id, rotated_on, odometer_km, pattern, location, notes, created_at";

export interface TireRotationRow {
  id: string;
  vehicle_id: string;
  tire_set_id: string | null;
  rotated_on: string;
  odometer_km: number | string;
  pattern: RotationPattern;
  location: string | null;
  notes: string | null;
  created_at: string;
}

export function toTireRotation(row: TireRotationRow): TireRotation {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    tireSetId: row.tire_set_id,
    performedOn: row.rotated_on,
    odometerKm: Number(row.odometer_km),
    pattern: row.pattern,
    location: row.location,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_service_intervals` everywhere. */
export const INTERVAL_COLUMNS =
  "id, vehicle_id, service_key, interval_km, interval_months, enabled";

export interface IntervalRow {
  id: string;
  vehicle_id: string;
  service_key: string;
  interval_km: number | string | null;
  interval_months: number | string | null;
  enabled: boolean;
}

export function toInterval(row: IntervalRow): ServiceInterval {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    serviceKey: row.service_key,
    intervalKm: row.interval_km === null ? null : Number(row.interval_km),
    intervalMonths: row.interval_months === null ? null : Number(row.interval_months),
    enabled: row.enabled,
  };
}

/** Columns selected from `vehicle_parts` everywhere. */
export const PART_COLUMNS =
  "id, vehicle_id, category, brand, model, part_number, installed_on, installed_odometer_km, status, replaced_on, replaced_odometer_km, replaces_part_id, maintenance_entry_id, cost_cad, vendor, notes, created_at";

export interface PartRow {
  id: string;
  vehicle_id: string;
  category: string;
  brand: string;
  model: string | null;
  part_number: string | null;
  installed_on: string;
  installed_odometer_km: number | string | null;
  status: PartStatus;
  replaced_on: string | null;
  replaced_odometer_km: number | string | null;
  replaces_part_id: string | null;
  maintenance_entry_id: string | null;
  cost_cad: number | string | null;
  vendor: string | null;
  notes: string | null;
  created_at: string;
}

const nullableNumber = (value: number | string | null): number | null =>
  value === null ? null : Number(value);

export function toPart(row: PartRow): Part {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    category: row.category,
    brand: row.brand,
    model: row.model,
    partNumber: row.part_number,
    installedOn: row.installed_on,
    installedOdometerKm: nullableNumber(row.installed_odometer_km),
    status: row.status,
    replacedOn: row.replaced_on,
    replacedOdometerKm: nullableNumber(row.replaced_odometer_km),
    replacesPartId: row.replaces_part_id,
    maintenanceEntryId: row.maintenance_entry_id,
    costCad: nullableNumber(row.cost_cad),
    vendor: row.vendor,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Columns selected from `vehicle_expenses` everywhere. */
export const EXPENSE_COLUMNS =
  "id, vehicle_id, category, amount_cad, spent_on, vendor, notes, created_at";

export interface ExpenseRow {
  id: string;
  vehicle_id: string;
  category: ExpenseCategory;
  amount_cad: number | string;
  spent_on: string;
  vendor: string | null;
  notes: string | null;
  created_at: string;
}

export function toStandaloneExpense(row: ExpenseRow): StandaloneExpense {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    category: row.category,
    amountCad: Number(row.amount_cad),
    spentOn: row.spent_on,
    vendor: row.vendor,
    notes: row.notes,
    createdAt: row.created_at,
  };
}

/** Columns selected from the `vehicle_expense_ledger` view (account_id/vehicle_id are filters only). */
export const LEDGER_COLUMNS =
  "source_type, source_id, category, amount_cad, spent_on, vendor, description";

export interface LedgerDbRow {
  source_type: LedgerSourceType;
  source_id: string;
  category: ExpenseCategory;
  amount_cad: number | string;
  spent_on: string;
  vendor: string | null;
  description: string | null;
}

export function toLedgerRow(row: LedgerDbRow): LedgerRow {
  return {
    sourceType: row.source_type,
    sourceId: row.source_id,
    category: row.category,
    amountCad: Number(row.amount_cad),
    spentOn: row.spent_on,
    vendor: row.vendor,
    description: row.description,
  };
}

/** One row of the `vehicle_spend_totals` RPC (NUMERIC arrives as number or string; coerce). */
export interface SpendTotalDbRow {
  category: string;
  total_cad: number | string;
  entry_count: number | string;
  grand_total_cad: number | string;
}

export function toSpendTotalRow(row: SpendTotalDbRow): SpendTotalRow {
  return {
    category: row.category,
    totalCad: Number(row.total_cad),
    entryCount: Number(row.entry_count),
    grandTotalCad: Number(row.grand_total_cad),
  };
}

/** Columns selected from `vehicle_issues` everywhere. */
export const ISSUE_COLUMNS =
  "id, vehicle_id, title, symptoms, noticed_on, odometer_km, status, troubleshooting_notes, resolution, resolved_on, resolved_by_maintenance_id, resolved_by_part_id, created_at";

export interface IssueRow {
  id: string;
  vehicle_id: string;
  title: string;
  symptoms: string | null;
  noticed_on: string;
  odometer_km: number | string | null;
  status: IssueStatus;
  troubleshooting_notes: string | null;
  resolution: string | null;
  resolved_on: string | null;
  resolved_by_maintenance_id: string | null;
  resolved_by_part_id: string | null;
  created_at: string;
}

/** Columns selected from `vehicle_issue_dtcs` (issue_id groups them onto their issue). */
export const ISSUE_DTC_COLUMNS = "issue_id, code, description";

export interface IssueDtcRow {
  issue_id: string;
  code: string;
  description: string | null;
}

/** Row -> DTO; `dtcs` are that issue's codes (see `groupDtcsByIssue`), sorted by code. */
export function toIssue(row: IssueRow, dtcs: IssueDtc[] = []): Issue {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    title: row.title,
    symptoms: row.symptoms,
    noticedOn: row.noticed_on,
    odometerKm: nullableNumber(row.odometer_km),
    status: row.status,
    troubleshootingNotes: row.troubleshooting_notes,
    resolution: row.resolution,
    resolvedOn: row.resolved_on,
    resolvedByMaintenanceId: row.resolved_by_maintenance_id,
    resolvedByPartId: row.resolved_by_part_id,
    createdAt: row.created_at,
    dtcs,
  };
}

/** issue_id -> that issue's codes, sorted by code. */
export function groupDtcsByIssue(rows: readonly IssueDtcRow[]): Map<string, IssueDtc[]> {
  const byIssue = new Map<string, IssueDtc[]>();
  for (const row of rows) {
    const list = byIssue.get(row.issue_id) ?? [];
    list.push({ code: row.code, description: row.description });
    byIssue.set(row.issue_id, list);
  }
  for (const list of byIssue.values()) list.sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  return byIssue;
}

/** Columns selected from the `vehicle_history` view (account_id/vehicle_id are filters only). */
export const HISTORY_COLUMNS =
  "event_type, source_id, occurred_on, odometer_km, subtype_key, title, detail, created_at";

export interface HistoryDbRow {
  event_type: HistoryEventType;
  source_id: string;
  occurred_on: string;
  odometer_km: number | string | null;
  subtype_key: string | null;
  title: string | null;
  detail: string | null;
  created_at: string;
}

export function toHistoryEvent(row: HistoryDbRow): HistoryEvent {
  return {
    eventType: row.event_type,
    sourceId: row.source_id,
    occurredOn: row.occurred_on,
    odometerKm: nullableNumber(row.odometer_km),
    subtypeKey: row.subtype_key,
    title: row.title,
    detail: row.detail,
    createdAt: row.created_at,
  };
}
