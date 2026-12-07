import { describe, expect, it } from "vitest";
import { addMonths, daysBetween, daysInMonth, isFuture, isValidIsoDate } from "./dates";

describe("daysBetween", () => {
  it("counts whole calendar days from -> to", () => {
    expect(daysBetween("2026-12-07", "2026-12-07")).toBe(0);
    expect(daysBetween("2026-12-07", "2026-12-08")).toBe(1);
    expect(daysBetween("2026-12-07", "2026-12-06")).toBe(-1);
  });

  it("crosses month, year and leap-day boundaries", () => {
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetween("2025-02-28", "2025-03-01")).toBe(1);
    expect(daysBetween("2026-01-01", "2027-01-01")).toBe(365);
  });
});

describe("isValidIsoDate", () => {
  it("accepts real calendar dates", () => {
    expect(isValidIsoDate("2026-12-04")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
  });

  it("rejects malformed and impossible dates", () => {
    expect(isValidIsoDate("")).toBe(false);
    expect(isValidIsoDate("2026-1-4")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2025-02-29")).toBe(false);
    expect(isValidIsoDate("2026-12-04T10:00:00Z")).toBe(false);
    expect(isValidIsoDate("not a date")).toBe(false);
  });
});

describe("isFuture", () => {
  it("is true only when the date is strictly after today", () => {
    expect(isFuture("2026-12-05", "2026-12-04")).toBe(true);
    expect(isFuture("2027-01-01", "2026-12-31")).toBe(true);
  });
  it("is false for today and the past", () => {
    expect(isFuture("2026-12-04", "2026-12-04")).toBe(false);
    expect(isFuture("2026-12-03", "2026-12-04")).toBe(false);
    expect(isFuture("2025-12-31", "2026-01-01")).toBe(false);
  });
});

describe("daysInMonth", () => {
  it("handles 28/29/30/31 day months", () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28); // not a leap year
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
  });
});

describe("addMonths", () => {
  it("adds whole months", () => {
    expect(addMonths("2026-01-15", 6)).toBe("2026-07-15");
    expect(addMonths("2026-06-03", 12)).toBe("2027-06-03");
  });

  it("clamps to the end of a shorter month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-08-31", 1)).toBe("2026-09-30");
    expect(addMonths("2024-02-29", 12)).toBe("2025-02-28");
  });

  it("rolls the year forward and back", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-12-31", 1)).toBe("2027-01-31");
    expect(addMonths("2026-01-31", -2)).toBe("2025-11-30");
    expect(addMonths("2026-03-15", -3)).toBe("2025-12-15");
  });

  it("handles zero and long spans", () => {
    expect(addMonths("2026-05-20", 0)).toBe("2026-05-20");
    expect(addMonths("2026-01-31", 72)).toBe("2032-01-31");
  });

  it("zero-pads month and day", () => {
    expect(addMonths("2026-01-05", 1)).toBe("2026-02-05");
  });
});
