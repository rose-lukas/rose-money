import { describe, expect, it } from "vitest";
import {
  LOW_TREAD_MM,
  accumulatedKm,
  activeSet,
  checkAgainstOpenInstallation,
  checkInstallOverlap,
  isLowTread,
  kmSinceLastRotation,
  summarizeTires,
  tireRpcErrorMessage,
  tireSetLabel,
  treadDeltas,
} from "./tires";
import type { TireInstallation, TireRotation, TireSet, TreadReading } from "./types";

let seq = 0;

function install(overrides: Partial<TireInstallation> = {}): TireInstallation {
  seq += 1;
  return {
    id: `i${seq}`,
    vehicleId: "v1",
    tireSetId: "s1",
    installedOn: "2026-10-12",
    installedOdometerKm: 49800,
    removedOn: null,
    removedOdometerKm: null,
    createdAt: "2026-10-12T12:00:00+00:00",
    ...overrides,
  };
}

function tireSet(overrides: Partial<TireSet> = {}): TireSet {
  seq += 1;
  return {
    id: `s${seq}`,
    vehicleId: "v1",
    season: "winter",
    brand: "Michelin",
    model: "X-Ice",
    size: "235/60R18",
    purchasedOn: null,
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00+00:00",
    ...overrides,
  };
}

function reading(overrides: Partial<TreadReading> = {}): TreadReading {
  seq += 1;
  return {
    id: `r${seq}`,
    tireSetId: "s1",
    measuredOn: "2026-10-12",
    depthMm: 8,
    createdAt: "2026-10-12T12:00:00+00:00",
    ...overrides,
  };
}

function rotation(overrides: Partial<TireRotation> = {}): TireRotation {
  seq += 1;
  return {
    id: `t${seq}`,
    vehicleId: "v1",
    tireSetId: "s1",
    performedOn: "2026-06-01",
    odometerKm: 52000,
    createdAt: "2026-06-01T12:00:00+00:00",
    pattern: "front_to_back",
    location: null,
    notes: null,
    ...overrides,
  };
}

describe("accumulatedKm", () => {
  it("is 0 for a set that was never installed", () => {
    expect(accumulatedKm([], 61350)).toBe(0);
  });

  it("counts an open installation up to the current odometer", () => {
    expect(accumulatedKm([install({ installedOdometerKm: 49800 })], 61350)).toBe(11550);
  });

  it("counts a closed installation up to its removal odometer, ignoring current", () => {
    const closed = install({
      installedOdometerKm: 49800,
      removedOn: "2026-12-01",
      removedOdometerKm: 55100,
    });
    expect(accumulatedKm([closed], 90000)).toBe(5300);
  });

  it("sums multiple installations (closed and open)", () => {
    const first = install({ installedOdometerKm: 10000, removedOn: "2025-04-20", removedOdometerKm: 18000 });
    const second = install({ installedOdometerKm: 30000, removedOn: "2026-04-20", removedOdometerKm: 36500 });
    const third = install({ installedOdometerKm: 60000 });
    expect(accumulatedKm([first, second, third], 61350)).toBe(8000 + 6500 + 1350);
  });

  it("never goes negative (odometer corrected below an install reading)", () => {
    expect(accumulatedKm([install({ installedOdometerKm: 60000 })], 55000)).toBe(0);
    const odd = install({ installedOdometerKm: 60000, removedOn: "2026-12-01", removedOdometerKm: 59000 });
    expect(accumulatedKm([odd], 70000)).toBe(0);
  });

  it("is 0 when installed and current readings are equal", () => {
    expect(accumulatedKm([install({ installedOdometerKm: 61350 })], 61350)).toBe(0);
  });
});

describe("activeSet", () => {
  it("returns the set with the open installation", () => {
    const summer = tireSet({ id: "summer", season: "summer" });
    const winter = tireSet({ id: "winter" });
    const open = install({ tireSetId: "winter" });
    const closed = install({ tireSetId: "summer", removedOn: "2026-10-12", removedOdometerKm: 49800 });
    expect(activeSet([summer, winter], [closed, open])).toEqual({ set: winter, installation: open });
  });

  it("is null when nothing is installed", () => {
    const summer = tireSet({ id: "summer" });
    const closed = install({ tireSetId: "summer", removedOn: "2026-10-12", removedOdometerKm: 49800 });
    expect(activeSet([summer], [closed])).toBeNull();
    expect(activeSet([summer], [])).toBeNull();
    expect(activeSet([], [])).toBeNull();
  });

  it("is null when the open installation points at an unknown set", () => {
    expect(activeSet([tireSet({ id: "a" })], [install({ tireSetId: "zzz" })])).toBeNull();
  });
});

describe("summarizeTires", () => {
  it("reports on-vehicle vs in-storage and per-set accumulated km", () => {
    const summer = tireSet({ id: "summer", season: "summer" });
    const winter = tireSet({ id: "winter" });
    const spare = tireSet({ id: "spare", season: "all_season" });
    const installs = [
      install({ tireSetId: "summer", installedOdometerKm: 20000, removedOn: "2026-10-12", removedOdometerKm: 38240 }),
      install({ tireSetId: "winter", installedOdometerKm: 49800 }),
    ];
    const rows = summarizeTires([summer, winter, spare], installs, 61350);
    expect(rows.map((r) => [r.set.id, r.status, r.accumulatedKm])).toEqual([
      ["summer", "in_storage", 18240],
      ["winter", "on_vehicle", 11550],
      ["spare", "in_storage", 0],
    ]);
    expect(rows[1].installation?.id).toBe(installs[1].id);
    expect(rows[0].installation).toBeNull();
  });
});

describe("treadDeltas", () => {
  it("returns newest first with the change from the previous reading", () => {
    const a = reading({ measuredOn: "2026-10-12", depthMm: 8.0 });
    const b = reading({ measuredOn: "2026-11-20", depthMm: 7.2 });
    const c = reading({ measuredOn: "2026-12-04", depthMm: 6.5 });
    const out = treadDeltas([b, a, c]);
    expect(out.map((r) => r.reading.id)).toEqual([c.id, b.id, a.id]);
    expect(out.map((r) => r.deltaMm)).toEqual([-0.7, -0.8, null]);
    expect(out[0].previous?.id).toBe(b.id);
    expect(out[2].previous).toBeNull();
  });

  it("returns an empty list for no readings", () => {
    expect(treadDeltas([])).toEqual([]);
  });

  it("has no delta for a single reading", () => {
    expect(treadDeltas([reading()])[0].deltaMm).toBeNull();
  });

  it("reports an increase (e.g. different measuring spot) as positive", () => {
    const a = reading({ measuredOn: "2026-10-12", depthMm: 6.0 });
    const b = reading({ measuredOn: "2026-11-12", depthMm: 6.3 });
    expect(treadDeltas([a, b])[0].deltaMm).toBe(0.3);
  });

  it("breaks same-day ties by created_at, then id", () => {
    const early = reading({ measuredOn: "2026-10-12", depthMm: 7.0, createdAt: "2026-10-12T08:00:00+00:00" });
    const late = reading({ measuredOn: "2026-10-12", depthMm: 6.8, createdAt: "2026-10-12T09:00:00+00:00" });
    const out = treadDeltas([late, early]);
    expect(out[0].reading).toBe(late);
    expect(out[0].deltaMm).toBe(-0.2);
  });

  it("does not leak floating point noise", () => {
    const a = reading({ measuredOn: "2026-01-01", depthMm: 8.1 });
    const b = reading({ measuredOn: "2026-02-01", depthMm: 7.0 });
    expect(treadDeltas([a, b])[0].deltaMm).toBe(-1.1);
  });
});

describe("isLowTread", () => {
  it("is informational below 3.0 mm only", () => {
    expect(LOW_TREAD_MM).toBe(3);
    expect(isLowTread(2.9)).toBe(true);
    expect(isLowTread(0)).toBe(true);
    expect(isLowTread(3.0)).toBe(false);
    expect(isLowTread(6.5)).toBe(false);
  });
});

describe("kmSinceLastRotation", () => {
  it("is null when no rotation is recorded", () => {
    expect(kmSinceLastRotation([], 61350)).toBeNull();
  });

  it("measures from the latest rotation", () => {
    const old = rotation({ performedOn: "2025-10-01", odometerKm: 40000 });
    const latest = rotation({ performedOn: "2026-06-01", odometerKm: 52000 });
    expect(kmSinceLastRotation([old, latest], 61350)).toBe(9350);
  });

  it("uses one shared baseline for the vehicle, whichever set was rotated", () => {
    const setA = rotation({ tireSetId: "a", performedOn: "2026-03-01", odometerKm: 50000 });
    const setB = rotation({ tireSetId: "b", performedOn: "2026-09-01", odometerKm: 58000 });
    const none = rotation({ tireSetId: null, performedOn: "2026-02-01", odometerKm: 47000 });
    expect(kmSinceLastRotation([setA, setB, none], 61350)).toBe(3350);
  });

  it("agrees with the status baseline (date, then odometer, then created_at)", () => {
    const low = rotation({ performedOn: "2026-06-01", odometerKm: 52000 });
    const high = rotation({ performedOn: "2026-06-01", odometerKm: 52500 });
    expect(kmSinceLastRotation([low, high], 61350)).toBe(8850);
  });

  it("is 0 right after a rotation at the current odometer and never negative", () => {
    expect(kmSinceLastRotation([rotation({ odometerKm: 61350 })], 61350)).toBe(0);
    expect(kmSinceLastRotation([rotation({ odometerKm: 70000 })], 61350)).toBe(0);
  });
});

describe("tireSetLabel", () => {
  it("joins brand and model", () => {
    expect(tireSetLabel({ brand: "Michelin", model: "X-Ice" })).toBe("Michelin X-Ice");
  });
  it("falls back to the brand alone", () => {
    expect(tireSetLabel({ brand: "Michelin", model: null })).toBe("Michelin");
  });
});

describe("checkAgainstOpenInstallation", () => {
  const open = install({ installedOn: "2026-10-12", installedOdometerKm: 49800 });

  it("accepts the same or later date and km", () => {
    expect(checkAgainstOpenInstallation(open, { on: "2026-10-12", odometerKm: 49800 })).toEqual({ ok: true });
    expect(checkAgainstOpenInstallation(open, { on: "2026-12-04", odometerKm: 61350 })).toEqual({ ok: true });
  });

  it("blocks a reading lower than the install odometer", () => {
    const result = checkAgainstOpenInstallation(open, { on: "2026-12-04", odometerKm: 49000 });
    expect(result).toMatchObject({ ok: false, field: "odometer" });
    expect(!result.ok && result.error).toContain("49,800");
  });

  it("blocks a date before the install date", () => {
    const result = checkAgainstOpenInstallation(open, { on: "2026-10-01", odometerKm: 61350 });
    expect(result).toMatchObject({ ok: false, field: "performed_on" });
    expect(!result.ok && result.error).toContain("Oct 12, 2026");
  });

  it("is ok when nothing is installed", () => {
    expect(checkAgainstOpenInstallation(null, { on: "2026-01-01", odometerKm: 1 })).toEqual({ ok: true });
  });
});

describe("tireRpcErrorMessage", () => {
  it("maps each named RPC exception to a friendly message", () => {
    for (const code of [
      "TIRE_ODO_LOWER",
      "TIRE_DATE_EARLIER",
      "TIRE_SET_ARCHIVED",
      "TIRE_ALREADY_ON",
      "TIRE_OTHER_ON",
      "TIRE_SET_NOT_FOUND",
      "TIRE_OVERLAP",
    ]) {
      const message = tireRpcErrorMessage(code);
      expect(message).toBeTruthy();
      expect(message).not.toContain("TIRE_");
    }
  });

  it("finds the code inside a longer database message", () => {
    expect(tireRpcErrorMessage("P0001: TIRE_ALREADY_ON")).toMatch(/already on/i);
  });

  it("returns null for anything else so callers fall back to a generic message", () => {
    expect(tireRpcErrorMessage("connection reset")).toBeNull();
    expect(tireRpcErrorMessage(undefined)).toBeNull();
  });
});

describe("checkInstallOverlap", () => {
  const past = install({
    id: "past",
    installedOn: "2026-04-01",
    installedOdometerKm: 40000,
    removedOn: "2026-10-12",
    removedOdometerKm: 49800,
  });
  const open = install({ id: "open", installedOn: "2026-10-12", installedOdometerKm: 49800 });

  it("accepts a date and odometer at or after every past removal", () => {
    expect(checkInstallOverlap([open, past], open.id, { on: "2026-10-12", odometerKm: 49800 })).toEqual({ ok: true });
    expect(checkInstallOverlap([open, past], open.id, { on: "2026-12-04", odometerKm: 61350 })).toEqual({ ok: true });
  });

  it("blocks a date before a past removal", () => {
    const result = checkInstallOverlap([past], null, { on: "2026-09-01", odometerKm: 61350 });
    expect(result).toMatchObject({ ok: false, field: "performed_on" });
    expect(!result.ok && result.error).toContain("Oct 12, 2026");
  });

  it("blocks an odometer below a past removal", () => {
    const result = checkInstallOverlap([past], null, { on: "2026-12-04", odometerKm: 45000 });
    expect(result).toMatchObject({ ok: false, field: "odometer" });
    expect(!result.ok && result.error).toContain("49,800");
  });

  it("ignores the installation being closed in the same call", () => {
    const closing = install({ id: "closing", removedOn: "2026-12-30", removedOdometerKm: 70000 });
    expect(checkInstallOverlap([closing], closing.id, { on: "2026-12-04", odometerKm: 61350 })).toEqual({ ok: true });
  });

  it("ignores open installations and is ok with no history", () => {
    expect(checkInstallOverlap([open], null, { on: "2020-01-01", odometerKm: 1 })).toEqual({ ok: true });
    expect(checkInstallOverlap([], null, { on: "2020-01-01", odometerKm: 1 })).toEqual({ ok: true });
  });
});
