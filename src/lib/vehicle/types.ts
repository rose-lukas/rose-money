/**
 * Domain DTOs for Rose Vehicle (camelCase). Pure types only: nothing here may
 * import Supabase, Next, or React (AD-1).
 */

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  year: number;
  plate: string | null;
  vin: string | null;
  initialOdometerKm: number;
  currentOdometerKm: number;
  /** ISO timestamp, or null while the vehicle is active. */
  archivedAt: string | null;
  /** ISO timestamp. */
  createdAt: string;
}

/** Per-field validation messages, keyed by form field name. */
export type FieldErrors = Record<string, string>;

/**
 * Result shape for vehicle server actions (AD-12). Actions throw only when the
 * caller is unauthenticated.
 */
export type ActionResult<T extends object = object> =
  | ({ success: true } & T)
  | { error: string; fieldErrors?: FieldErrors; currentKm?: number }
  | { needsConfirm: "odometer_regression"; currentKm: number };

/** The six coarse Service Types (DB CHECK on vehicle_maintenance.service_type). */
export type MaintenanceType =
  | "oil_change"
  | "brakes"
  | "fluids"
  | "repair"
  | "inspection"
  | "other";

/** Anything that records "service X was done on a date at a reading". */
export interface DoneRecord {
  /** `YYYY-MM-DD` */
  performedOn: string;
  odometerKm: number;
  /** ISO timestamp; last tie-breaker. */
  createdAt: string;
}

export interface MaintenanceEntry extends DoneRecord {
  id: string;
  vehicleId: string;
  serviceType: MaintenanceType;
  serviceKey: string;
  /** null = no cost recorded. Cost is stored here only (AD-9). */
  costCad: number | null;
  /** null for DIY jobs or when no vendor was entered. */
  vendor: string | null;
  isDiy: boolean;
  notes: string | null;
}

/** Tire Set season (DB CHECK on vehicle_tire_sets.season). */
export type TireSeason = "summer" | "winter" | "all_season";

/** Rotation pattern (DB CHECK on vehicle_tire_rotations.pattern). */
export type RotationPattern = "front_to_back" | "cross" | "side_to_side" | "other";

export interface TireSet {
  id: string;
  vehicleId: string;
  season: TireSeason;
  brand: string;
  model: string | null;
  /** Free text, e.g. `235/60R18`. */
  size: string;
  /** `YYYY-MM-DD`, or null when not entered. */
  purchasedOn: string | null;
  /** ISO timestamp, or null while the set is active. Sets are never hard-deleted. */
  archivedAt: string | null;
  createdAt: string;
}

/** One stretch of a set being on the car. Open while `removedOn` is null. */
export interface TireInstallation {
  id: string;
  vehicleId: string;
  tireSetId: string;
  installedOn: string;
  installedOdometerKm: number;
  removedOn: string | null;
  removedOdometerKm: number | null;
  createdAt: string;
}

export interface TreadReading {
  id: string;
  tireSetId: string;
  /** `YYYY-MM-DD` */
  measuredOn: string;
  /** Millimetres, to 0.1. */
  depthMm: number;
  createdAt: string;
}

/** A rotation is a DoneRecord (`performedOn` = rotated_on) so the status baseline is shared. */
export interface TireRotation extends DoneRecord {
  id: string;
  vehicleId: string;
  /** The set rotated; null when none was recorded. */
  tireSetId: string | null;
  pattern: RotationPattern;
  location: string | null;
  notes: string | null;
}

/** Maintenance status of one interval (AD-6). Computed at read time, never stored. */
export type ServiceStatus = "ok" | "due_soon" | "overdue" | "no_record";

/** The interval dimension that trips first ("whichever comes first"). */
export type IntervalDimension = "km" | "months";

/**
 * A per-vehicle service interval (FR-13/14). At least one of `intervalKm` /
 * `intervalMonths` is set (DB CHECK). Disabled intervals are skipped by status.
 */
export interface ServiceInterval {
  id: string;
  vehicleId: string;
  serviceKey: string;
  intervalKm: number | null;
  intervalMonths: number | null;
  enabled: boolean;
}

/** DB CHECK on vehicle_parts.status. */
export type PartStatus = "installed" | "replaced";

/**
 * A part on (or formerly on) the vehicle (FR-16). `replacesPartId` points at
 * the part this one replaced; each part is replaced at most once, so a chain is
 * a straight line (AD-8). Cost is stored here only (AD-9).
 */
export interface Part {
  id: string;
  vehicleId: string;
  /** A key from `PART_CATEGORIES` (validated in the action, not by a DB CHECK). */
  category: string;
  brand: string;
  model: string | null;
  partNumber: string | null;
  /** `YYYY-MM-DD` */
  installedOn: string;
  /** Optional on parts (AD-4). */
  installedOdometerKm: number | null;
  status: PartStatus;
  /** Set iff `status` is `replaced`. */
  replacedOn: string | null;
  replacedOdometerKm: number | null;
  replacesPartId: string | null;
  /** Optional link to the Maintenance Entry this part was fitted during. */
  maintenanceEntryId: string | null;
  costCad: number | null;
  vendor: string | null;
  notes: string | null;
  createdAt: string;
}

/** DB CHECK on vehicle_expenses.category and the category column of the ledger view. */
export type ExpenseCategory = "maintenance" | "parts" | "repair" | "tools" | "other";

/** Where a ledger row's amount is stored (AD-9). */
export type LedgerSourceType = "maintenance" | "part" | "standalone";

/** One row of the `vehicle_expense_ledger` view. */
export interface LedgerRow {
  sourceType: LedgerSourceType;
  sourceId: string;
  category: ExpenseCategory;
  amountCad: number;
  /** `YYYY-MM-DD` */
  spentOn: string;
  vendor: string | null;
  description: string | null;
}

/** A standalone expense (tools, other purchases) - the only expense rows the app writes. */
export interface StandaloneExpense {
  id: string;
  vehicleId: string;
  category: ExpenseCategory;
  amountCad: number;
  spentOn: string;
  vendor: string | null;
  notes: string | null;
  createdAt: string;
}

/**
 * One row of `vehicle_spend_totals`: the category total plus the grand total of
 * the whole result set, both computed in SQL (AD-9; never summed in TS).
 */
export interface SpendTotalRow {
  category: string;
  totalCad: number;
  entryCount: number;
  grandTotalCad: number;
}

/** DB CHECK on vehicle_issues.status. */
export type IssueStatus = "open" | "diagnosing" | "resolved";

/** One trouble code on an Issue (`vehicle_issue_dtcs`); `code` matches `^[PBCU][0-9A-F]{4}$`. */
export interface IssueDtc {
  code: string;
  description: string | null;
}

/**
 * A problem with the vehicle (FR-21). `resolution`/`resolvedOn` are set iff
 * `status` is `resolved`; at most one of the two resolved-by links is set
 * (AD-11). Odometer is optional (AD-4).
 */
export interface Issue {
  id: string;
  vehicleId: string;
  title: string;
  symptoms: string | null;
  /** `YYYY-MM-DD` */
  noticedOn: string;
  odometerKm: number | null;
  status: IssueStatus;
  /** One editable text; "Add note" appends dated lines (see `appendNote`). */
  troubleshootingNotes: string | null;
  resolution: string | null;
  resolvedOn: string | null;
  resolvedByMaintenanceId: string | null;
  resolvedByPartId: string | null;
  createdAt: string;
  dtcs: IssueDtc[];
}

/** `vehicle_history.event_type` (AD-10). Phase 2 adds values by appending UNION branches. */
export type HistoryEventType =
  | "maintenance"
  | "rotation"
  | "tire_installed"
  | "tire_removed"
  | "part_installed"
  | "issue";

/** One row of the `vehicle_history` view minus the account/vehicle filter columns (AD-10). */
export interface HistoryEvent {
  eventType: HistoryEventType;
  /**
   * Id of the record the event opens: the maintenance entry, rotation, part or
   * issue; for tire events the Tire Set (its page is the tap-through target).
   */
  sourceId: string;
  /** `YYYY-MM-DD` */
  occurredOn: string;
  /** null when the record has no reading. */
  odometerKm: number | null;
  /** service_key | rotation pattern | tire season | part category | issue status. */
  subtypeKey: string | null;
  title: string | null;
  detail: string | null;
  createdAt: string;
}
