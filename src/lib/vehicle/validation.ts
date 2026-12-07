import { deriveServiceType, getCatalogEntry } from "./catalog";
import { isFuture, isValidIsoDate } from "./dates";
import { formatCalendarDate } from "./format";
import { appendNote } from "./issues";
import { isPartCategory } from "./parts";
import { isExpenseCategory } from "./spend";
import { isRotationPattern, isTireSeason } from "./tires";
import type {
  ExpenseCategory,
  FieldErrors,
  IssueDtc,
  MaintenanceType,
  RotationPattern,
  TireSeason,
} from "./types";

export const TEXT_MAX = 200;
export const PLATE_MAX = 20;
export const VIN_MAX = 17;
export const MIN_YEAR = 1900;
export const MAX_ODOMETER_KM = 9_999_999;
export const NOTES_MAX = 2000;
/** NUMERIC(10,2) ceiling. */
export const MAX_COST_CAD = 99_999_999.99;
/** Earliest accepted calendar date for a record. */
export const MIN_RECORD_DATE = "1900-01-01";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Strips thousands separators (`,`, space, no-break space) from an integer
 * entry, but only when they really group by three ("61,350", "1 248"). Anything
 * else with a separator ("61,35", "78,40" typed with a decimal comma) returns
 * null so it is rejected instead of silently becoming 6135 / 7840.
 */
function stripGrouping(integerPart: string): string | null {
  if (/^\d+$/.test(integerPart)) return integerPart;
  if (/^\d{1,3}([,\s\u00a0\u202f]\d{3})+$/.test(integerPart)) {
    return integerPart.replace(/[,\s\u00a0\u202f]/g, "");
  }
  return null;
}

/**
 * Parses an odometer/distance entry into whole km. Accepts thousands
 * separators (commas / spaces) that group by three; rejects blanks, negatives,
 * decimals and misplaced separators.
 */
export function parseKm(raw: string | null | undefined): ParseResult<number> {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return { ok: false, error: "Enter the odometer in km." };
  const digits = stripGrouping(trimmed);
  if (digits === null) {
    return { ok: false, error: "Use whole kilometres, e.g. 61350." };
  }
  const value = Number(digits);
  if (value > MAX_ODOMETER_KM) {
    return { ok: false, error: `Odometer can't be more than ${MAX_ODOMETER_KM.toLocaleString("en-CA")} km.` };
  }
  return { ok: true, value };
}

export interface VehicleDetailsInput {
  make: string;
  model: string;
  year: string;
  plate: string;
  vin: string;
}

export interface VehicleDetails {
  make: string;
  model: string;
  year: number;
  plate: string | null;
  vin: string | null;
}

export interface NewVehicleInput extends VehicleDetailsInput {
  odometer: string;
}

export interface NewVehicle extends VehicleDetails {
  initialOdometerKm: number;
}

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: FieldErrors };

interface ValidationContext {
  /** Calendar year "today", injected by the shell (the core never reads the clock). */
  currentYear: number;
}

export function validateVehicleDetails(
  input: VehicleDetailsInput,
  ctx: ValidationContext
): Validation<VehicleDetails> {
  const errors: FieldErrors = {};

  const make = input.make.trim();
  if (!make) errors.make = "Enter the make.";
  else if (make.length > TEXT_MAX) errors.make = `Make must be ${TEXT_MAX} characters or fewer.`;

  const model = input.model.trim();
  if (!model) errors.model = "Enter the model.";
  else if (model.length > TEXT_MAX) errors.model = `Model must be ${TEXT_MAX} characters or fewer.`;

  const maxYear = ctx.currentYear + 1;
  const yearText = input.year.trim();
  let year = 0;
  if (!yearText) {
    errors.year = "Enter the year.";
  } else if (!/^\d{4}$/.test(yearText)) {
    errors.year = "Enter a 4-digit year, e.g. 2022.";
  } else {
    year = Number(yearText);
    if (year < MIN_YEAR || year > maxYear) {
      errors.year = `Enter a year between ${MIN_YEAR} and ${maxYear}.`;
    }
  }

  const plate = input.plate.trim().toUpperCase();
  if (plate.length > PLATE_MAX) errors.plate = `Plate must be ${PLATE_MAX} characters or fewer.`;

  const vin = input.vin.trim().toUpperCase();
  if (vin.length > VIN_MAX) errors.vin = `VIN must be ${VIN_MAX} characters or fewer.`;
  else if (vin && !/^[A-Z0-9]+$/.test(vin)) errors.vin = "VIN can only use letters and digits.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: { make, model, year, plate: plate || null, vin: vin || null },
  };
}

export function validateNewVehicle(
  input: NewVehicleInput,
  ctx: ValidationContext
): Validation<NewVehicle> {
  const details = validateVehicleDetails(input, ctx);
  const odometer = parseKm(input.odometer);

  const errors: FieldErrors = details.ok ? {} : { ...details.errors };
  if (!odometer.ok) errors.odometer = odometer.error;

  if (!details.ok || !odometer.ok) return { ok: false, errors };

  return { ok: true, value: { ...details.value, initialOdometerKm: odometer.value } };
}

/**
 * Parses an optional CAD amount (AD-3). Blank = no cost (null). Accepts a `$`
 * sign, commas and spaces; at most two decimals; never negative.
 */
export function parseCostCad(raw: string | null | undefined): ParseResult<number | null> {
  const text = (raw ?? "").replace(/\$/g, "").trim();
  if (text === "") return { ok: true, value: null };
  if (text.startsWith("-")) return { ok: false, error: "Cost can't be negative." };

  const invalid: ParseResult<number | null> = {
    ok: false,
    error: "Enter the cost in dollars and cents, e.g. 78.40.",
  };
  const dot = text.indexOf(".");
  const integerPart = dot === -1 ? text : text.slice(0, dot);
  const decimalPart = dot === -1 ? "" : text.slice(dot + 1);
  if (dot !== -1 && !/^\d{1,2}$/.test(decimalPart)) return invalid;
  // A comma must group by three: "78,40" is rejected, never read as $7,840.
  const digits = stripGrouping(integerPart);
  if (digits === null) return invalid;

  const value = Number(dot === -1 ? digits : `${digits}.${decimalPart}`);
  if (value > MAX_COST_CAD) {
    return { ok: false, error: "That cost is too large. Check the amount." };
  }
  return { ok: true, value };
}

export interface MaintenanceInput {
  serviceKey: string;
  /** `YYYY-MM-DD` */
  performedOn: string;
  odometer: string;
  cost: string;
  /** "diy" | "shop"; anything else is treated as DIY. */
  who: string;
  vendor: string;
  notes: string;
}

export interface MaintenanceDetails {
  serviceKey: string;
  serviceType: MaintenanceType;
  performedOn: string;
  odometerKm: number;
  costCad: number | null;
  isDiy: boolean;
  vendor: string | null;
  notes: string | null;
}

/**
 * Validates a Maintenance Entry (FR-5, AD-5, AD-12). `today` is injected (the
 * America/Toronto date); the service type comes from the catalog, never from
 * the input. Error keys match the form field names.
 */
export function validateMaintenanceEntry(
  input: MaintenanceInput,
  ctx: { today: string }
): Validation<MaintenanceDetails> {
  const errors: FieldErrors = {};

  const serviceKey = input.serviceKey.trim();
  const serviceType = serviceKey ? deriveServiceType(serviceKey) : null;
  if (!serviceKey) errors.service_key = "Pick what was done.";
  else if (!serviceType) errors.service_key = "Pick one of the listed services.";

  const performedOn = input.performedOn.trim();
  if (!performedOn) errors.performed_on = "Enter the date.";
  else if (!isValidIsoDate(performedOn) || performedOn < MIN_RECORD_DATE) {
    errors.performed_on = "Enter a valid date.";
  } else if (isFuture(performedOn, ctx.today)) {
    errors.performed_on = "Date can't be in the future.";
  }

  const odometer = parseKm(input.odometer);
  if (!odometer.ok) errors.odometer = odometer.error;

  const cost = parseCostCad(input.cost);
  if (!cost.ok) errors.cost = cost.error;

  const isDiy = input.who.trim().toLowerCase() !== "shop";
  const vendorText = input.vendor.trim();
  if (!isDiy && vendorText.length > TEXT_MAX) {
    errors.vendor = `Vendor must be ${TEXT_MAX} characters or fewer.`;
  }

  const notes = input.notes.trim();
  if (notes.length > NOTES_MAX) {
    errors.notes = `Notes must be ${NOTES_MAX} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0 || !serviceType || !odometer.ok || !cost.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      serviceKey,
      serviceType,
      performedOn,
      odometerKm: odometer.value,
      costCad: cost.value,
      isDiy,
      vendor: isDiy ? null : vendorText || null,
      notes: notes || null,
    },
  };
}

/** Message for a bad calendar date, or null when it is a real, non-future, post-1900 date. */
function dateError(value: string, today: string, missing: string): string | null {
  if (!value) return missing;
  if (!isValidIsoDate(value) || value < MIN_RECORD_DATE) return "Enter a valid date.";
  if (isFuture(value, today)) return "Date can't be in the future.";
  return null;
}

export interface TireSetInput {
  season: string;
  brand: string;
  model: string;
  size: string;
  /** `YYYY-MM-DD` or blank. */
  purchasedOn: string;
}

export interface TireSetDetails {
  season: TireSeason;
  brand: string;
  model: string | null;
  size: string;
  purchasedOn: string | null;
}

/** Validates a Tire Set (FR-7). Error keys match the form field names. */
export function validateTireSet(
  input: TireSetInput,
  ctx: { today: string }
): Validation<TireSetDetails> {
  const errors: FieldErrors = {};

  const season = input.season.trim();
  if (!isTireSeason(season)) errors.season = "Pick summer, winter or all-season.";

  const brand = input.brand.trim();
  if (!brand) errors.brand = "Enter the brand.";
  else if (brand.length > TEXT_MAX) errors.brand = `Brand must be ${TEXT_MAX} characters or fewer.`;

  const model = input.model.trim();
  if (model.length > TEXT_MAX) errors.model = `Model must be ${TEXT_MAX} characters or fewer.`;

  const size = input.size.trim();
  if (!size) errors.size = "Enter the size, e.g. 235/60R18.";
  else if (size.length > TEXT_MAX) errors.size = `Size must be ${TEXT_MAX} characters or fewer.`;

  const purchasedOn = input.purchasedOn.trim();
  if (purchasedOn) {
    const problem = dateError(purchasedOn, ctx.today, "");
    if (problem) errors.purchased_on = problem;
  }

  if (Object.keys(errors).length > 0 || !isTireSeason(season)) return { ok: false, errors };

  return {
    ok: true,
    value: { season, brand, model: model || null, size, purchasedOn: purchasedOn || null },
  };
}

/** Deepest tread we accept (mm). */
export const MAX_TREAD_MM = 30;

/**
 * Parses tread depth in mm (FR-10): 0 to 30 in 0.1 mm steps. A decimal comma is
 * accepted. Blank, negative, above 30 and finer-than-0.1 values are rejected.
 */
export function parseTreadMm(raw: string | null | undefined): ParseResult<number> {
  const text = (raw ?? "").trim().replace(",", ".");
  if (text === "") return { ok: false, error: "Enter the tread depth in mm." };
  if (text.startsWith("-")) return { ok: false, error: "Tread depth can't be negative." };
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return { ok: false, error: "Enter the tread depth in mm, e.g. 6.5." };
  }
  const value = Number(text);
  if (value > MAX_TREAD_MM) {
    return { ok: false, error: `Tread depth can't be more than ${MAX_TREAD_MM} mm.` };
  }
  if (Math.abs(value * 10 - Math.round(value * 10)) > 1e-9) {
    return { ok: false, error: "Use steps of 0.1 mm, e.g. 6.5." };
  }
  return { ok: true, value: Math.round(value * 10) / 10 };
}

export interface TreadReadingInput {
  depth: string;
  measuredOn: string;
}

export interface TreadReadingDetails {
  depthMm: number;
  measuredOn: string;
}

export function validateTreadReading(
  input: TreadReadingInput,
  ctx: { today: string }
): Validation<TreadReadingDetails> {
  const errors: FieldErrors = {};

  const depth = parseTreadMm(input.depth);
  if (!depth.ok) errors.depth_mm = depth.error;

  const measuredOn = input.measuredOn.trim();
  const dateProblem = dateError(measuredOn, ctx.today, "Enter the date.");
  if (dateProblem) errors.measured_on = dateProblem;

  if (Object.keys(errors).length > 0 || !depth.ok) return { ok: false, errors };
  return { ok: true, value: { depthMm: depth.value, measuredOn } };
}

export interface RotationInput {
  rotatedOn: string;
  odometer: string;
  pattern: string;
  location: string;
  notes: string;
}

export interface RotationDetails {
  rotatedOn: string;
  odometerKm: number;
  pattern: RotationPattern;
  location: string | null;
  notes: string | null;
}

/** Validates a Tire Rotation (FR-11). No per-tire positions. */
export function validateRotation(
  input: RotationInput,
  ctx: { today: string }
): Validation<RotationDetails> {
  const errors: FieldErrors = {};

  const rotatedOn = input.rotatedOn.trim();
  const dateProblem = dateError(rotatedOn, ctx.today, "Enter the date.");
  if (dateProblem) errors.rotated_on = dateProblem;

  const odometer = parseKm(input.odometer);
  if (!odometer.ok) errors.odometer = odometer.error;

  const pattern = input.pattern.trim();
  if (!isRotationPattern(pattern)) errors.pattern = "Pick how the tires were rotated.";

  const location = input.location.trim();
  if (location.length > TEXT_MAX) errors.location = `Location must be ${TEXT_MAX} characters or fewer.`;

  const notes = input.notes.trim();
  if (notes.length > NOTES_MAX) errors.notes = `Notes must be ${NOTES_MAX} characters or fewer.`;

  if (Object.keys(errors).length > 0 || !odometer.ok || !isRotationPattern(pattern)) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      rotatedOn,
      odometerKm: odometer.value,
      pattern,
      location: location || null,
      notes: notes || null,
    },
  };
}

export interface TireMountInput {
  performedOn: string;
  odometer: string;
}

export interface TireMountDetails {
  performedOn: string;
  odometerKm: number;
}

/** Date + odometer for installing, swapping or removing a set (FR-8). */
export function validateTireMount(
  input: TireMountInput,
  ctx: { today: string }
): Validation<TireMountDetails> {
  const errors: FieldErrors = {};

  const performedOn = input.performedOn.trim();
  const dateProblem = dateError(performedOn, ctx.today, "Enter the date.");
  if (dateProblem) errors.performed_on = dateProblem;

  const odometer = parseKm(input.odometer);
  if (!odometer.ok) errors.odometer = odometer.error;

  if (Object.keys(errors).length > 0 || !odometer.ok) return { ok: false, errors };
  return { ok: true, value: { performedOn, odometerKm: odometer.value } };
}

/** Longest interval we accept, in months (100 years). */
export const MAX_INTERVAL_MONTHS = 1200;

/** Optional positive whole number; blank = null (that dimension is off). */
function parseOptionalPositiveInt(
  raw: string,
  max: number,
  messages: { format: string; zero: string; tooLarge: string }
): ParseResult<number | null> {
  const text = raw.trim();
  if (text === "") return { ok: true, value: null };
  const digits = stripGrouping(text);
  if (digits === null) return { ok: false, error: messages.format };
  const value = Number(digits);
  if (value < 1) return { ok: false, error: messages.zero };
  if (value > max) return { ok: false, error: messages.tooLarge };
  return { ok: true, value };
}

export interface IntervalInput {
  km: string;
  months: string;
}

export interface IntervalDetails {
  intervalKm: number | null;
  intervalMonths: number | null;
}

/**
 * Validates a service interval (FR-14): km only, months only or both; neither
 * is rejected (mirrors the DB CHECK). Error keys: `interval_km`,
 * `interval_months`, and `interval` for the "neither" case.
 */
export function validateInterval(input: IntervalInput): Validation<IntervalDetails> {
  const errors: FieldErrors = {};

  const km = parseOptionalPositiveInt(input.km.trim(), MAX_ODOMETER_KM, {
    format: "Use whole kilometres, e.g. 8000.",
    zero: "Distance must be more than 0 km, or leave it blank.",
    tooLarge: `Distance can't be more than ${MAX_ODOMETER_KM.toLocaleString("en-CA")} km.`,
  });
  if (!km.ok) errors.interval_km = km.error;

  const months = parseOptionalPositiveInt(input.months.trim(), MAX_INTERVAL_MONTHS, {
    format: "Use whole months, e.g. 6.",
    zero: "Months must be more than 0, or leave it blank.",
    tooLarge: `Months can't be more than ${MAX_INTERVAL_MONTHS.toLocaleString("en-CA")}.`,
  });
  if (!months.ok) errors.interval_months = months.error;

  if (km.ok && months.ok && km.value === null && months.value === null) {
    errors.interval = "Enter a distance in km, a number of months, or both.";
  }

  if (!km.ok || !months.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { intervalKm: km.value, intervalMonths: months.value } };
}

export interface NewIntervalInput extends IntervalInput {
  serviceKey: string;
}

export interface NewIntervalDetails extends IntervalDetails {
  serviceKey: string;
}

/** "Add interval": a catalog service key plus a valid interval. Whether the key already has a row is the action's check. */
export function validateNewInterval(input: NewIntervalInput): Validation<NewIntervalDetails> {
  const interval = validateInterval(input);
  const errors: FieldErrors = interval.ok ? {} : { ...interval.errors };

  const serviceKey = input.serviceKey.trim();
  if (!serviceKey) errors.service_key = "Pick a service.";
  else if (!getCatalogEntry(serviceKey)) errors.service_key = "Pick a service from the list.";

  if (Object.keys(errors).length > 0 || !interval.ok) return { ok: false, errors };
  return { ok: true, value: { serviceKey, ...interval.value } };
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PartInput {
  category: string;
  brand: string;
  model: string;
  partNumber: string;
  /** `YYYY-MM-DD` */
  installedOn: string;
  /** Blank = not recorded (parts' odometers are optional, AD-4). */
  odometer: string;
  cost: string;
  vendor: string;
  notes: string;
  /** Blank = no link. */
  maintenanceEntryId: string;
}

export interface PartDetails {
  category: string;
  brand: string;
  model: string | null;
  partNumber: string | null;
  installedOn: string;
  installedOdometerKm: number | null;
  costCad: number | null;
  vendor: string | null;
  notes: string | null;
  maintenanceEntryId: string | null;
}

/**
 * Validates a Part (FR-16, AD-12). Used for add, edit and the new part of a
 * replacement. Error keys match the form field names. Whether the linked
 * entry belongs to this vehicle is the action's check.
 */
export function validatePart(input: PartInput, ctx: { today: string }): Validation<PartDetails> {
  const errors: FieldErrors = {};

  const category = input.category.trim();
  if (!category) errors.category = "Pick a category.";
  else if (!isPartCategory(category)) errors.category = "Pick a category from the list.";

  const brand = input.brand.trim();
  if (!brand) errors.brand = "Enter the brand.";
  else if (brand.length > TEXT_MAX) errors.brand = `Brand must be ${TEXT_MAX} characters or fewer.`;

  const model = input.model.trim();
  if (model.length > TEXT_MAX) errors.model = `Model must be ${TEXT_MAX} characters or fewer.`;

  const partNumber = input.partNumber.trim();
  if (partNumber.length > TEXT_MAX) {
    errors.part_number = `Part number must be ${TEXT_MAX} characters or fewer.`;
  }

  const installedOn = input.installedOn.trim();
  const dateProblem = dateError(installedOn, ctx.today, "Enter the install date.");
  if (dateProblem) errors.installed_on = dateProblem;

  let installedOdometerKm: number | null = null;
  if (input.odometer.trim() !== "") {
    const odometer = parseKm(input.odometer);
    if (odometer.ok) installedOdometerKm = odometer.value;
    else errors.odometer = odometer.error;
  }

  const cost = parseCostCad(input.cost);
  if (!cost.ok) errors.cost = cost.error;

  const vendor = input.vendor.trim();
  if (vendor.length > TEXT_MAX) errors.vendor = `Vendor must be ${TEXT_MAX} characters or fewer.`;

  const notes = input.notes.trim();
  if (notes.length > NOTES_MAX) errors.notes = `Notes must be ${NOTES_MAX} characters or fewer.`;

  const entryId = input.maintenanceEntryId.trim();
  if (entryId && !UUID_PATTERN.test(entryId)) {
    errors.maintenance_entry_id = "Pick an entry from the list, or leave it blank.";
  }

  if (Object.keys(errors).length > 0 || !cost.ok) return { ok: false, errors };

  return {
    ok: true,
    value: {
      category,
      brand,
      model: model || null,
      partNumber: partNumber || null,
      installedOn,
      installedOdometerKm,
      costCad: cost.value,
      vendor: vendor || null,
      notes: notes || null,
      maintenanceEntryId: entryId || null,
    },
  };
}

export interface ExpenseInput {
  category: string;
  amount: string;
  /** `YYYY-MM-DD` */
  spentOn: string;
  vendor: string;
  notes: string;
}

export interface ExpenseDetails {
  category: ExpenseCategory;
  amountCad: number;
  spentOn: string;
  vendor: string | null;
  notes: string | null;
}

/**
 * Validates a standalone Expense (FR-19). The amount must be more than $0.00:
 * the ledger only lists costs above zero, so a zero row would silently vanish.
 */
export function validateExpense(
  input: ExpenseInput,
  ctx: { today: string }
): Validation<ExpenseDetails> {
  const errors: FieldErrors = {};

  const category = input.category.trim();
  if (!isExpenseCategory(category)) errors.category = "Pick a category.";

  const amount = parseCostCad(input.amount);
  if (!amount.ok) errors.amount = amount.error;
  else if (amount.value === null) errors.amount = "Enter the amount.";
  else if (amount.value <= 0) errors.amount = "Amount must be more than $0.00.";

  const spentOn = input.spentOn.trim();
  const dateProblem = dateError(spentOn, ctx.today, "Enter the date.");
  if (dateProblem) errors.spent_on = dateProblem;

  const vendor = input.vendor.trim();
  if (vendor.length > TEXT_MAX) errors.vendor = `Vendor must be ${TEXT_MAX} characters or fewer.`;

  const notes = input.notes.trim();
  if (notes.length > NOTES_MAX) errors.notes = `Notes must be ${NOTES_MAX} characters or fewer.`;

  if (
    Object.keys(errors).length > 0 ||
    !isExpenseCategory(category) ||
    !amount.ok ||
    amount.value === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      category,
      amountCad: amount.value,
      spentOn,
      vendor: vendor || null,
      notes: notes || null,
    },
  };
}

// ---------------------------------------------------------------------------
// Issues and DTCs (FR-21..FR-23, AD-11)
// ---------------------------------------------------------------------------

/** Same pattern as the DB CHECK on `vehicle_issue_dtcs.code`. */
export const DTC_PATTERN = /^[PBCU][0-9A-F]{4}$/;
export const DTC_FORMAT_MESSAGE = "Use one letter (P, B, C, U) and four hex digits, e.g. P0301.";
/** Most codes one issue can carry (a sanity bound, not a DB limit). */
export const MAX_DTCS_PER_ISSUE = 30;

export type DtcResult = { ok: true; code: string } | { ok: false; error: string };

/**
 * Trims and uppercases a trouble code, then checks it against the same pattern
 * the database enforces (AD-11): one of P/B/C/U and four hex digits.
 */
export function normalizeDtc(raw: string | null | undefined): DtcResult {
  const code = (raw ?? "").trim().toUpperCase();
  return DTC_PATTERN.test(code) ? { ok: true, code } : { ok: false, error: DTC_FORMAT_MESSAGE };
}

/**
 * The DTC chip input's commit step (UX §6.6): splits what was typed or pasted
 * on commas/spaces/newlines and adds each valid, new code. Invalid codes are
 * not added and the first problem is reported (format or "already added").
 */
export function addDtcCodes(
  existing: readonly IssueDtc[],
  raw: string
): { dtcs: IssueDtc[]; added: string[]; error: string | null } {
  const dtcs = [...existing];
  const added: string[] = [];
  let error: string | null = null;

  for (const token of raw.split(/[\s,;]+/).filter(Boolean)) {
    const parsed = normalizeDtc(token);
    if (!parsed.ok) {
      error ??= parsed.error;
      continue;
    }
    if (dtcs.some((d) => d.code === parsed.code)) {
      error ??= `${parsed.code} already added.`;
      continue;
    }
    dtcs.push({ code: parsed.code, description: null });
    added.push(parsed.code);
  }
  return { dtcs, added, error };
}

/**
 * Parses the form's `dtcs` field (a JSON array of `{ code, description }`):
 * normalises every code, drops duplicates (first wins) and trims descriptions.
 * Blank = no codes.
 */
export function parseDtcDrafts(raw: string | null | undefined): ParseResult<IssueDtc[]> {
  const text = (raw ?? "").trim();
  if (text === "") return { ok: true, value: [] };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "Couldn't read the trouble codes. Remove them and add them again." };
  }
  if (!Array.isArray(data)) {
    return { ok: false, error: "Couldn't read the trouble codes. Remove them and add them again." };
  }
  if (data.length > MAX_DTCS_PER_ISSUE) {
    return { ok: false, error: `An issue can have at most ${MAX_DTCS_PER_ISSUE} trouble codes.` };
  }

  const seen = new Set<string>();
  const value: IssueDtc[] = [];
  for (const item of data) {
    if (typeof item !== "object" || item === null) {
      return { ok: false, error: "Couldn't read the trouble codes. Remove them and add them again." };
    }
    const entry = item as { code?: unknown; description?: unknown };
    const code = normalizeDtc(typeof entry.code === "string" ? entry.code : "");
    if (!code.ok) return { ok: false, error: code.error };
    const description = typeof entry.description === "string" ? entry.description.trim() : "";
    if (description.length > TEXT_MAX) {
      return {
        ok: false,
        error: `${code.code}: description must be ${TEXT_MAX} characters or fewer.`,
      };
    }
    if (seen.has(code.code)) continue;
    seen.add(code.code);
    value.push({ code: code.code, description: description || null });
  }
  return { ok: true, value };
}

export interface IssueInput {
  title: string;
  symptoms: string;
  /** `YYYY-MM-DD` */
  noticedOn: string;
  /** Blank = not recorded (issue odometers are optional, AD-4). */
  odometer: string;
  /** "open" | "diagnosing"; blank = open. Resolving has its own flow. */
  status: string;
  notes: string;
}

export interface IssueDetails {
  title: string;
  symptoms: string | null;
  noticedOn: string;
  odometerKm: number | null;
  status: "open" | "diagnosing";
  troubleshootingNotes: string | null;
}

/** Validates the Issue form (FR-21). Error keys match the form field names. */
export function validateIssue(input: IssueInput, ctx: { today: string }): Validation<IssueDetails> {
  const errors: FieldErrors = {};

  const title = input.title.trim();
  if (!title) errors.title = "Enter a short title.";
  else if (title.length > TEXT_MAX) errors.title = `Title must be ${TEXT_MAX} characters or fewer.`;

  const symptoms = input.symptoms.trim();
  if (symptoms.length > NOTES_MAX) {
    errors.symptoms = `Symptoms must be ${NOTES_MAX} characters or fewer.`;
  }

  const noticedOn = input.noticedOn.trim();
  const dateProblem = dateError(noticedOn, ctx.today, "Enter the date you noticed it.");
  if (dateProblem) errors.noticed_on = dateProblem;

  let odometerKm: number | null = null;
  if (input.odometer.trim() !== "") {
    const odometer = parseKm(input.odometer);
    if (odometer.ok) odometerKm = odometer.value;
    else errors.odometer = odometer.error;
  }

  const statusText = input.status.trim();
  const status = statusText === "" ? "open" : statusText;
  if (status !== "open" && status !== "diagnosing") errors.status = "Pick Open or Diagnosing.";

  const notes = input.notes.trim();
  if (notes.length > NOTES_MAX) {
    errors.notes = `Notes must be ${NOTES_MAX} characters or fewer.`;
  }

  if (Object.keys(errors).length > 0 || (status !== "open" && status !== "diagnosing")) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      title,
      symptoms: symptoms || null,
      noticedOn,
      odometerKm,
      status,
      troubleshootingNotes: notes || null,
    },
  };
}

/** The record an issue was fixed by: a Maintenance Entry or a Part, never both (AD-11). */
export type FixChoice = { kind: "maintenance" | "part"; id: string };

/** Parses the resolve form's "linked fix" select; blank / "none" = no link. */
export function parseFixChoice(
  raw: string | null | undefined
): { ok: true; fix: FixChoice | null } | { ok: false; error: string } {
  const text = (raw ?? "").trim();
  if (text === "" || text === "none") return { ok: true, fix: null };

  const colon = text.indexOf(":");
  const kind = colon === -1 ? "" : text.slice(0, colon);
  const id = colon === -1 ? "" : text.slice(colon + 1);
  if ((kind === "maintenance" || kind === "part") && UUID_PATTERN.test(id)) {
    return { ok: true, fix: { kind, id } };
  }
  return { ok: false, error: "Pick a repair from the list, or leave it blank." };
}

export interface ResolutionInput {
  resolution: string;
  /** `YYYY-MM-DD` */
  resolvedOn: string;
  /** `maintenance:<id>` | `part:<id>` | blank */
  fix: string;
}

export interface ResolutionDetails {
  resolution: string;
  resolvedOn: string;
  fix: FixChoice | null;
}

/**
 * Resolving an issue requires the resolution text and the date (FR-21, mirrors
 * the DB CHECK); the linked fix is optional. The date can't be in the future or
 * before the date the issue was noticed. Error keys: `resolution`,
 * `resolved_on`, `fix`.
 */
export function validateResolution(
  input: ResolutionInput,
  ctx: { today: string; noticedOn: string }
): Validation<ResolutionDetails> {
  const errors: FieldErrors = {};

  const resolution = input.resolution.trim();
  if (!resolution) errors.resolution = "Describe how it was resolved.";
  else if (resolution.length > NOTES_MAX) {
    errors.resolution = `Resolution must be ${NOTES_MAX} characters or fewer.`;
  }

  const resolvedOn = input.resolvedOn.trim();
  const dateProblem = dateError(resolvedOn, ctx.today, "Enter the date it was resolved.");
  if (dateProblem) errors.resolved_on = dateProblem;
  else if (resolvedOn < ctx.noticedOn) {
    errors.resolved_on = `Can't be before the date noticed (${formatCalendarDate(ctx.noticedOn)}).`;
  }

  const fix = parseFixChoice(input.fix);
  if (!fix.ok) errors.fix = fix.error;

  if (Object.keys(errors).length > 0 || !fix.ok) return { ok: false, errors };
  return { ok: true, value: { resolution, resolvedOn, fix: fix.fix } };
}

/**
 * "Add note" (UX §6.6): the dated line appended to the existing notes, or an
 * error when the note is blank or the combined notes would pass the length limit.
 */
export function validateIssueNote(
  note: string,
  existing: string | null,
  today: string
): { ok: true; notes: string } | { ok: false; error: string } {
  if (note.trim() === "") return { ok: false, error: "Write a note first." };
  const notes = appendNote(existing, note, today);
  if (notes.length > NOTES_MAX) {
    return {
      ok: false,
      error: `Notes are full (${NOTES_MAX.toLocaleString("en-CA")} characters). Edit the notes to make room.`,
    };
  }
  return { ok: true, notes };
}
