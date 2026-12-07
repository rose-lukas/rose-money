import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatKm, formatVehicleName, formatVinTail } from "./format";

describe("formatKm", () => {
  it("groups thousands (en-CA) and appends km with a non-breaking thin space", () => {
    expect(formatKm(61350)).toBe("61,350\u202fkm");
    expect(formatKm(0)).toBe("0\u202fkm");
    expect(formatKm(1234567)).toBe("1,234,567\u202fkm");
  });
});

describe("formatVehicleName", () => {
  it("is year make model", () => {
    expect(formatVehicleName({ year: 2022, make: "Kia", model: "Carnival" })).toBe(
      "2022 Kia Carnival"
    );
  });
});

describe("formatVinTail", () => {
  it("returns the last four characters", () => {
    expect(formatVinTail("KNDMB5C1XN6123456")).toBe("3456");
  });
  it("returns null for empty VINs", () => {
    expect(formatVinTail(null)).toBeNull();
    expect(formatVinTail("")).toBeNull();
  });
  it("returns short VINs whole", () => {
    expect(formatVinTail("AB1")).toBe("AB1");
  });
});

describe("formatCalendarDate", () => {
  it("formats a YYYY-MM-DD calendar date without shifting the day", () => {
    expect(formatCalendarDate("2026-12-04")).toBe("Dec 4, 2026");
    expect(formatCalendarDate("2026-01-01")).toBe("Jan 1, 2026");
    expect(formatCalendarDate("2024-02-29")).toBe("Feb 29, 2024");
    expect(formatCalendarDate("2026-12-31")).toBe("Dec 31, 2026");
  });
  it("returns the input unchanged when it is not a valid date", () => {
    expect(formatCalendarDate("garbage")).toBe("garbage");
  });
});
