import { describe, expect, it } from "vitest";
import { DEFAULT_SERVICE_INTERVALS, SERVICE_CATALOG } from "./catalog";
import {
  addableServices,
  buildEditorRows,
  differsFromDefault,
  formatIntervalSummary,
  getDefaultInterval,
  missingDefaultIntervals,
  nextDuePreview,
  statusRowHref,
} from "./intervals";
import { buildServiceStatusRows } from "./service-status";
import type { DoneRecord, ServiceInterval } from "./types";

const km = (n: string) => `${n}\u202fkm`;

let id = 0;
function ivl(serviceKey: string, intervalKm: number | null, intervalMonths: number | null, enabled = true): ServiceInterval {
  id += 1;
  return { id: `i${id}`, vehicleId: "v1", serviceKey, intervalKm, intervalMonths, enabled };
}

describe("formatIntervalSummary", () => {
  it("formats km, months or both (UX §1)", () => {
    expect(formatIntervalSummary({ intervalKm: 8000, intervalMonths: 6 })).toBe(`${km("8,000")} / 6 mo`);
    expect(formatIntervalSummary({ intervalKm: 8000, intervalMonths: null })).toBe(km("8,000"));
    expect(formatIntervalSummary({ intervalKm: null, intervalMonths: 24 })).toBe("24 mo");
  });
});

describe("defaults", () => {
  it("DEFAULT_SERVICE_INTERVALS is the 12 rows from the addendum", () => {
    expect(DEFAULT_SERVICE_INTERVALS).toHaveLength(12);
    expect(DEFAULT_SERVICE_INTERVALS.every((d) => d.intervalKm !== null || d.intervalMonths !== null)).toBe(true);
  });

  it("getDefaultInterval finds a default or null", () => {
    expect(getDefaultInterval("oil_change")).toEqual({ serviceKey: "oil_change", intervalKm: 8000, intervalMonths: 6 });
    expect(getDefaultInterval("battery_check")).toEqual({ serviceKey: "battery_check", intervalKm: null, intervalMonths: 24 });
    expect(getDefaultInterval("repair")).toBeNull();
    expect(getDefaultInterval("nope")).toBeNull();
  });

  it("missingDefaultIntervals returns every default for a new vehicle", () => {
    expect(missingDefaultIntervals([])).toEqual([...DEFAULT_SERVICE_INTERVALS]);
  });

  it("missingDefaultIntervals returns only the defaults without a row (idempotent seeding)", () => {
    const existing = DEFAULT_SERVICE_INTERVALS.slice(0, 10).map((d) => d.serviceKey);
    expect(missingDefaultIntervals(existing).map((d) => d.serviceKey)).toEqual(
      DEFAULT_SERVICE_INTERVALS.slice(10).map((d) => d.serviceKey)
    );
    expect(missingDefaultIntervals(DEFAULT_SERVICE_INTERVALS.map((d) => d.serviceKey))).toEqual([]);
  });

  it("missingDefaultIntervals ignores custom (non-default) rows", () => {
    expect(missingDefaultIntervals(["repair", "brake_pads"])).toHaveLength(12);
  });
});

describe("addableServices", () => {
  it("lists catalog keys that have no interval row, in catalog order", () => {
    const all = DEFAULT_SERVICE_INTERVALS.map((d) => d.serviceKey);
    expect(addableServices(all).map((s) => s.key)).toEqual([
      "brake_pads",
      "brake_rotors",
      "other_fluid",
      "repair",
      "other",
    ]);
  });

  it("drops a key once it has a row, and carries the label", () => {
    const all = DEFAULT_SERVICE_INTERVALS.map((d) => d.serviceKey);
    const result = addableServices([...all, "brake_pads"]);
    expect(result.map((s) => s.key)).not.toContain("brake_pads");
    expect(addableServices(all)[0]).toEqual({ key: "brake_pads", label: "Brake pads" });
  });

  it("is empty when every catalog key has a row", () => {
    expect(addableServices(SERVICE_CATALOG.map((entry) => entry.key))).toEqual([]);
  });
});

describe("differsFromDefault", () => {
  it("is false when values match the default, true when edited", () => {
    expect(differsFromDefault(ivl("oil_change", 8000, 6))).toBe(false);
    expect(differsFromDefault(ivl("oil_change", 10000, 6))).toBe(true);
    expect(differsFromDefault(ivl("oil_change", 8000, null))).toBe(true);
  });

  it("is false for keys without a default (nothing to reset to)", () => {
    expect(differsFromDefault(ivl("repair", 5000, null))).toBe(false);
  });

  it("ignores the enabled flag", () => {
    expect(differsFromDefault(ivl("oil_change", 8000, 6, false))).toBe(false);
  });
});

describe("nextDuePreview", () => {
  const last: DoneRecord = { performedOn: "2026-12-04", odometerKm: 61350, createdAt: "x" };

  it("shows km and date for both dimensions", () => {
    expect(nextDuePreview({ intervalKm: 8000, intervalMonths: 6 }, last)).toBe(
      `Next due after last service: ${km("61,350")} + ${km("8,000")} = ${km("69,350")} or Jun 4, 2027`
    );
  });

  it("shows only the dimension that is set", () => {
    expect(nextDuePreview({ intervalKm: 8000, intervalMonths: null }, last)).toBe(
      `Next due after last service: ${km("61,350")} + ${km("8,000")} = ${km("69,350")}`
    );
    expect(nextDuePreview({ intervalKm: null, intervalMonths: 6 }, last)).toBe(
      "Next due after last service: Jun 4, 2027"
    );
  });

  it("is null with no record or no dimension", () => {
    expect(nextDuePreview({ intervalKm: 8000, intervalMonths: 6 }, null)).toBeNull();
    expect(nextDuePreview({ intervalKm: null, intervalMonths: null }, last)).toBeNull();
  });
});

describe("statusRowHref", () => {
  it("links maintenance keys to the log filtered by service type, rotation to Tires", () => {
    expect(statusRowHref("oil_change")).toBe("/vehicle/log?type=oil_change");
    expect(statusRowHref("coolant")).toBe("/vehicle/log?type=fluids");
    expect(statusRowHref("tire_rotation")).toBe("/vehicle/tires");
    expect(statusRowHref("unknown_key")).toBe("/vehicle/log");
  });
});

describe("buildEditorRows", () => {
  it("lists enabled intervals in status order, then disabled ones in catalog order", () => {
    const intervals = [
      ivl("battery_check", null, 24, false),
      ivl("coolant", 120000, 60),
      ivl("oil_change", 8000, 6),
      ivl("brake_fluid", 60000, 36, false),
    ];
    const statusRows = buildServiceStatusRows({
      intervals,
      maintenance: [],
      rotations: [],
      currentKm: 1000,
      today: "2026-12-07",
    });
    const rows = buildEditorRows(intervals, statusRows);
    expect(rows.map((r) => r.interval.serviceKey)).toEqual(["oil_change", "coolant", "brake_fluid", "battery_check"]);
    expect(rows[0].status?.result.status).toBe("no_record");
    expect(rows[2].status).toBeNull();
    expect(rows[3].status).toBeNull();
  });
});
