/**
 * Calendar-date helpers. Dates are `YYYY-MM-DD` strings (never `Date`) so there
 * is no timezone shift, and "today" is always injected (AD-1, AD-3).
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** True for a real calendar date in strict `YYYY-MM-DD` form. */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

/** True when `date` is strictly after `today` (both `YYYY-MM-DD`). */
export function isFuture(date: string, today: string): boolean {
  return date > today;
}

/**
 * Whole calendar days from `from` to `to` (negative when `to` is earlier). Both
 * must be valid `YYYY-MM-DD`. Computed from UTC day numbers, so DST and the
 * viewer's timezone never shift the result.
 */
export function daysBetween(from: string, to: string): number {
  const dayNumber = (iso: string): number => {
    const match = ISO_DATE_RE.exec(iso);
    if (!match) throw new Error(`Invalid date: ${iso}`);
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000;
  };
  return Math.round(dayNumber(to) - dayNumber(from));
}

/**
 * Adds (or subtracts) whole months, clamping to the end of a shorter month:
 * Jan 31 + 1 month = Feb 28/29. `isoDate` must be a valid date.
 */
export function addMonths(isoDate: string, months: number): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) throw new Error(`Invalid date: ${isoDate}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const total = year * 12 + (month - 1) + months;
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12 + 12) % 12 + 1;
  const newDay = Math.min(day, daysInMonth(newYear, newMonth));

  return `${String(newYear).padStart(4, "0")}-${String(newMonth).padStart(2, "0")}-${String(newDay).padStart(2, "0")}`;
}
