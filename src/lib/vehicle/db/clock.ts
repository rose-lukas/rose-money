/**
 * "Today" as an America/Toronto calendar date (`YYYY-MM-DD`), computed once in
 * the shell and passed into the pure core (AD-1, AD-3). Lives in db/ because it
 * is the one place allowed to read the clock.
 */
export function getTodayToronto(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
