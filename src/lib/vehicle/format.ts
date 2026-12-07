import { isValidIsoDate } from "./dates";

const kmFormatter = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });

/** "61,350 km" — grouped (en-CA) with a narrow no-break space before the unit. */
export function formatKm(km: number): string {
  return `${kmFormatter.format(km)}\u202fkm`;
}

/** "2022 Kia Carnival" */
export function formatVehicleName(v: { year: number; make: string; model: string }): string {
  return `${v.year} ${v.make} ${v.model}`;
}

/** Last four characters of a VIN, or null when there is none. */
export function formatVinTail(vin: string | null | undefined): string | null {
  if (!vin) return null;
  return vin.length <= 4 ? vin : vin.slice(-4);
}

const calendarDateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * "Dec 4, 2026" from a `YYYY-MM-DD` calendar date. Built from UTC parts so the
 * day never shifts with the viewer's timezone (AD-3). Invalid input is
 * returned unchanged.
 */
export function formatCalendarDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return calendarDateFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}
