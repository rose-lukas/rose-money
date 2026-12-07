import { describe, expect, it } from "vitest";
import {
  buildServiceStatusRows,
  computeServiceStatus,
  lastPerServiceType,
  overallStatus,
  pickLastDone,
  summarizeStatuses,
} from "./service-status";
import type { DoneRecord, MaintenanceEntry, ServiceInterval, ServiceStatus } from "./types";

let seq = 0;
function entry(overrides: Partial<MaintenanceEntry> = {}): MaintenanceEntry {
  seq += 1;
  return {
    id: `m${seq}`,
    vehicleId: "v1",
    serviceType: "oil_change",
    serviceKey: "oil_change",
    performedOn: "2026-06-03",
    odometerKm: 52100,
    costCad: null,
    vendor: null,
    isDiy: true,
    notes: null,
    createdAt: "2026-06-03T12:00:00+00:00",
    ...overrides,
  };
}

describe("pickLastDone", () => {
  it("returns null when nothing matches", () => {
    expect(pickLastDone("oil_change", [], [])).toBeNull();
    expect(pickLastDone("oil_change", [entry({ serviceKey: "coolant", serviceType: "fluids" })], [])).toBeNull();
  });

  it("picks the latest entry by date", () => {
    const older = entry({ performedOn: "2025-12-01", odometerKm: 44000 });
    const newer = entry({ performedOn: "2026-06-03", odometerKm: 52100 });
    expect(pickLastDone("oil_change", [older, newer], [])).toBe(newer);
    expect(pickLastDone("oil_change", [newer, older], [])).toBe(newer);
  });

  it("breaks date ties by odometer, then created_at", () => {
    const low = entry({ performedOn: "2026-06-03", odometerKm: 52000 });
    const high = entry({ performedOn: "2026-06-03", odometerKm: 52100 });
    expect(pickLastDone("oil_change", [high, low], [])).toBe(high);

    const first = entry({ performedOn: "2026-06-03", odometerKm: 52100, createdAt: "2026-06-03T10:00:00+00:00" });
    const second = entry({ performedOn: "2026-06-03", odometerKm: 52100, createdAt: "2026-06-03T11:00:00+00:00" });
    expect(pickLastDone("oil_change", [second, first], [])).toBe(second);
    expect(pickLastDone("oil_change", [first, second], [])).toBe(second);
  });

  it("matches by exact service key only", () => {
    const oil = entry({ serviceKey: "oil_change" });
    const coolant = entry({ serviceKey: "coolant", serviceType: "fluids", performedOn: "2026-11-01" });
    expect(pickLastDone("oil_change", [oil, coolant], [])).toBe(oil);
  });

  it("counts entries whose key credits the requested key", () => {
    const inspection = entry({ serviceKey: "brake_inspection", serviceType: "brakes", performedOn: "2025-05-01" });
    const pads = entry({ serviceKey: "brake_pads", serviceType: "brakes", performedOn: "2026-03-10" });
    expect(pickLastDone("brake_inspection", [inspection, pads], [])).toBe(pads);
    // crediting is one-way: an inspection does not count as new pads
    expect(pickLastDone("brake_pads", [inspection, pads], [])).toBe(pads);
    expect(pickLastDone("brake_pads", [inspection], [])).toBeNull();
  });

  it("uses rotations for tire_rotation and ignores maintenance", () => {
    const rotation: DoneRecord = { performedOn: "2026-10-01", odometerKm: 60000, createdAt: "2026-10-01T09:00:00+00:00" };
    const oil = entry();
    expect(pickLastDone("tire_rotation", [oil], [rotation])).toBe(rotation);
    expect(pickLastDone("tire_rotation", [oil], [])).toBeNull();
  });

  it("does not use rotations for other keys", () => {
    const rotation: DoneRecord = { performedOn: "2026-10-01", odometerKm: 60000, createdAt: "2026-10-01T09:00:00+00:00" };
    expect(pickLastDone("oil_change", [], [rotation])).toBeNull();
  });

  it("does not mutate its input", () => {
    const list = [entry({ performedOn: "2025-01-01" }), entry({ performedOn: "2026-01-01" })];
    const copy = [...list];
    pickLastDone("oil_change", list, []);
    expect(list).toEqual(copy);
  });
});

describe("lastPerServiceType", () => {
  it("returns all six types in display order, null when never logged", () => {
    const result = lastPerServiceType([]);
    expect(result.map((r) => r.serviceType)).toEqual([
      "oil_change",
      "brakes",
      "fluids",
      "inspection",
      "repair",
      "other",
    ]);
    expect(result.every((r) => r.last === null)).toBe(true);
  });

  it("picks the latest entry per type across keys", () => {
    const brakeFluid = entry({ serviceKey: "brake_fluid", serviceType: "fluids", performedOn: "2026-01-10", odometerKm: 55000 });
    const coolant = entry({ serviceKey: "coolant", serviceType: "fluids", performedOn: "2026-05-20", odometerKm: 58000 });
    const oil = entry({ performedOn: "2026-12-04", odometerKm: 61350 });
    const result = lastPerServiceType([brakeFluid, oil, coolant]);

    expect(result.find((r) => r.serviceType === "fluids")?.last).toBe(coolant);
    expect(result.find((r) => r.serviceType === "oil_change")?.last).toBe(oil);
    expect(result.find((r) => r.serviceType === "brakes")?.last).toBeNull();
  });

  it("resolves ties by date, then odometer, then created_at (same ordering as pickLastDone)", () => {
    const a = entry({ performedOn: "2026-06-03", odometerKm: 52100, createdAt: "2026-06-03T10:00:00+00:00" });
    const b = entry({ performedOn: "2026-06-03", odometerKm: 52100, createdAt: "2026-06-03T11:00:00+00:00" });
    const c = entry({ performedOn: "2026-06-03", odometerKm: 51000, createdAt: "2026-06-03T23:00:00+00:00" });
    expect(lastPerServiceType([a, b, c])[0].last).toBe(b);
    expect(lastPerServiceType([c, b, a])[0].last).toBe(b);
  });

  it("groups by the stored service type", () => {
    const repair = entry({ serviceKey: "repair", serviceType: "repair" });
    const result = lastPerServiceType([repair]);
    expect(result.find((r) => r.serviceType === "repair")?.last).toBe(repair);
    expect(result.find((r) => r.serviceType === "other")?.last).toBeNull();
  });
});

const NOT_RECORDED = {
  status: "no_record",
  dueKm: null,
  dueOn: null,
  remainingKm: null,
  remainingDays: null,
  bindingBy: null,
} as const;

describe("computeServiceStatus", () => {
  const last: DoneRecord = {
    performedOn: "2026-06-03",
    odometerKm: 52100,
    createdAt: "2026-06-03T12:00:00+00:00",
  };
  const kmOnly = { intervalKm: 8000, intervalMonths: null };
  const monthsOnly = { intervalKm: null, intervalMonths: 6 };
  const both = { intervalKm: 8000, intervalMonths: 6 };
  const today = "2026-06-10";

  function km(currentKm: number, interval = kmOnly) {
    return computeServiceStatus({ interval, lastDone: last, currentKm, today });
  }
  function on(todayDate: string, interval = monthsOnly) {
    return computeServiceStatus({ interval, lastDone: last, currentKm: 52100, today: todayDate });
  }

  it("km only: reports due km, remaining km and no date", () => {
    expect(km(55000)).toEqual({
      status: "ok",
      dueKm: 60100,
      dueOn: null,
      remainingKm: 5100,
      remainingDays: null,
      bindingBy: "km",
    });
  });

  it("km only: due soon at exactly 10% of the interval remaining, ok one km before", () => {
    expect(km(59299).status).toBe("ok"); // 801 km left
    expect(km(59300).status).toBe("due_soon"); // 800 km left = 10% of 8,000
  });

  it("km only: exactly at the due km is due soon, one km past is overdue", () => {
    expect(km(60100)).toMatchObject({ status: "due_soon", remainingKm: 0 });
    expect(km(60101)).toMatchObject({ status: "overdue", remainingKm: -1 });
  });

  it("months only: due date uses addMonths with end-of-month clamp", () => {
    const result = computeServiceStatus({
      interval: monthsOnly,
      lastDone: { ...last, performedOn: "2026-08-31" },
      currentKm: 0,
      today,
    });
    expect(result.dueOn).toBe("2027-02-28");
    expect(result.dueKm).toBeNull();
    expect(result.remainingKm).toBeNull();
    expect(result.bindingBy).toBe("months");
  });

  it("months only: due soon at 30 days remaining, ok at 31", () => {
    // due 2026-12-03
    expect(on("2026-11-02")).toMatchObject({ status: "ok", remainingDays: 31 });
    expect(on("2026-11-03")).toMatchObject({ status: "due_soon", remainingDays: 30 });
  });

  it("months only: exactly on the due date is due soon, the next day is overdue", () => {
    expect(on("2026-12-03")).toMatchObject({ status: "due_soon", remainingDays: 0, dueOn: "2026-12-03" });
    expect(on("2026-12-04")).toMatchObject({ status: "overdue", remainingDays: -1 });
  });

  it("both: item is the worst dimension, binding names the one that trips", () => {
    // km fine (ok) but date overdue
    const byDate = computeServiceStatus({ interval: both, lastDone: last, currentKm: 53000, today: "2026-12-10" });
    expect(byDate).toMatchObject({ status: "overdue", bindingBy: "months" });
    // date fine (ok) but km overdue
    const byKm = computeServiceStatus({ interval: both, lastDone: last, currentKm: 61000, today });
    expect(byKm).toMatchObject({ status: "overdue", bindingBy: "km" });
    // km due soon, date ok -> due soon, km binds
    const soon = computeServiceStatus({ interval: both, lastDone: last, currentKm: 59500, today });
    expect(soon).toMatchObject({ status: "due_soon", bindingBy: "km" });
    // both ok -> ok
    expect(computeServiceStatus({ interval: both, lastDone: last, currentKm: 53000, today }).status).toBe("ok");
  });

  it("both: overdue beats due soon regardless of which dimension", () => {
    // km due soon (59500), date overdue
    const result = computeServiceStatus({ interval: both, lastDone: last, currentKm: 59500, today: "2027-01-01" });
    expect(result).toMatchObject({ status: "overdue", bindingBy: "months" });
  });

  it("both, same status: binds on the smaller share of its interval left", () => {
    // km: 8,000 - 7,500 = 500 left (6.25%); date: 20 of ~180 days left (11%) -> km binds
    const kmBinds = computeServiceStatus({ interval: both, lastDone: last, currentKm: 59600, today: "2026-11-13" });
    expect(kmBinds).toMatchObject({ status: "due_soon", bindingBy: "km", remainingKm: 500, remainingDays: 20 });
    // km: 700 left (8.75%); date: 5 days left (2.8%) -> months binds
    const dateBinds = computeServiceStatus({ interval: both, lastDone: last, currentKm: 59400, today: "2026-11-28" });
    expect(dateBinds).toMatchObject({ status: "due_soon", bindingBy: "months" });
  });

  it("never done is no_record, never overdue, even far past any interval", () => {
    expect(computeServiceStatus({ interval: both, lastDone: null, currentKm: 999999, today: "2099-01-01" })).toEqual(
      NOT_RECORDED
    );
  });

  it("an interval with neither dimension cannot produce a status", () => {
    expect(
      computeServiceStatus({ interval: { intervalKm: null, intervalMonths: null }, lastDone: last, currentKm: 1, today })
    ).toEqual(NOT_RECORDED);
  });

  it("a record at today with current odometer equal to its reading is ok", () => {
    const result = computeServiceStatus({ interval: both, lastDone: last, currentKm: 52100, today: "2026-06-03" });
    expect(result).toMatchObject({ status: "ok", remainingKm: 8000, dueOn: "2026-12-03" });
  });
});

describe("overallStatus", () => {
  it("is the worst of overdue > due_soon > ok", () => {
    expect(overallStatus(["ok", "due_soon", "overdue"])).toBe("overdue");
    expect(overallStatus(["ok", "due_soon"])).toBe("due_soon");
    expect(overallStatus(["ok", "ok"])).toBe("ok");
  });

  it("ignores no_record unless every interval is no_record", () => {
    expect(overallStatus(["no_record", "ok"])).toBe("ok");
    expect(overallStatus(["no_record", "due_soon"])).toBe("due_soon");
    expect(overallStatus(["no_record", "no_record"])).toBe("no_record");
  });

  it("no_record never makes overall overdue", () => {
    expect(overallStatus(["no_record", "no_record", "ok"])).not.toBe("overdue");
  });

  it("is no_record when there are no enabled intervals", () => {
    expect(overallStatus([])).toBe("no_record");
  });
});

describe("summarizeStatuses", () => {
  const s = (...statuses: ServiceStatus[]) => summarizeStatuses(statuses);

  it("counts overdue and due soon; no_record and ok are not counted", () => {
    expect(s("overdue", "overdue", "due_soon", "ok", "no_record")).toEqual({
      overall: "overdue",
      overdue: 2,
      dueSoon: 1,
    });
    expect(s("ok", "no_record")).toEqual({ overall: "ok", overdue: 0, dueSoon: 0 });
    expect(s("no_record")).toEqual({ overall: "no_record", overdue: 0, dueSoon: 0 });
    expect(s()).toEqual({ overall: "no_record", overdue: 0, dueSoon: 0 });
  });
});

describe("buildServiceStatusRows", () => {
  let id = 0;
  function ivl(
    serviceKey: string,
    intervalKm: number | null,
    intervalMonths: number | null,
    enabled = true
  ): ServiceInterval {
    id += 1;
    return { id: `i${id}`, vehicleId: "v1", serviceKey, intervalKm, intervalMonths, enabled };
  }
  const today = "2026-12-07";
  const currentKm = 61000;
  const rotation: DoneRecord = { performedOn: "2026-10-01", odometerKm: 56000, createdAt: "2026-10-01T12:00:00+00:00" };

  const intervals = [
    ivl("oil_change", 8000, 6),
    ivl("tire_rotation", 8000, 6),
    ivl("brake_inspection", 16000, 12),
    ivl("coolant", 120000, 60),
    ivl("battery_check", null, 24, false),
  ];
  const maintenance = [
    entry({ serviceKey: "oil_change", performedOn: "2026-06-03", odometerKm: 52100 }),
    entry({ serviceKey: "brake_pads", serviceType: "brakes", performedOn: "2026-03-01", odometerKm: 50000 }),
    entry({ serviceKey: "battery_check", serviceType: "inspection", performedOn: "2020-01-01", odometerKm: 1000 }),
  ];

  const rows = buildServiceStatusRows({ intervals, maintenance, rotations: [rotation], currentKm, today });

  it("skips disabled intervals", () => {
    expect(rows.map((r) => r.interval.serviceKey)).not.toContain("battery_check");
    expect(rows).toHaveLength(4);
  });

  it("tire_rotation uses rotations, other keys use maintenance (with credits)", () => {
    const byKey = Object.fromEntries(rows.map((r) => [r.interval.serviceKey, r]));
    expect(byKey.tire_rotation.lastDone).toBe(rotation);
    expect(byKey.tire_rotation.result.status).toBe("ok");
    // brake_pads credits brake_inspection
    expect(byKey.brake_inspection.lastDone?.odometerKm).toBe(50000);
    expect(byKey.brake_inspection.result.dueKm).toBe(66000);
    expect(byKey.oil_change.result.status).toBe("overdue");
    expect(byKey.coolant.result.status).toBe("no_record");
    expect(byKey.coolant.lastDone).toBeNull();
  });

  it("does not let maintenance entries satisfy the rotation interval", () => {
    const only = buildServiceStatusRows({
      intervals: [ivl("tire_rotation", 8000, 6)],
      maintenance: [entry({ serviceKey: "tire_rotation" })],
      rotations: [],
      currentKm,
      today,
    });
    expect(only[0].result.status).toBe("no_record");
  });

  it("sorts worst first: overdue, due soon, no record, ok; ties by nearest due", () => {
    expect(rows.map((r) => r.interval.serviceKey)).toEqual([
      "oil_change", // overdue
      "coolant", // no record
      "brake_inspection", // ok, ~23% of its date interval left
      "tire_rotation", // ok, ~38% of its km interval left
    ]);
  });

  it("puts due soon between overdue and no record", () => {
    const sorted = buildServiceStatusRows({
      intervals: [
        ivl("coolant", 120000, 60),
        ivl("oil_change", 8000, 6),
        ivl("brake_fluid", 60000, 36),
        ivl("general_inspection", 20000, 12),
      ],
      maintenance: [
        entry({ serviceKey: "oil_change", odometerKm: 53500, performedOn: "2026-12-01" }), // 500 km left
        entry({ serviceKey: "brake_fluid", serviceType: "fluids", odometerKm: 1000, performedOn: "2020-01-01" }),
        entry({ serviceKey: "general_inspection", serviceType: "inspection", odometerKm: 60000, performedOn: "2026-12-01" }),
      ],
      rotations: [],
      currentKm,
      today,
    });
    expect(sorted.map((r) => `${r.interval.serviceKey}:${r.result.status}`)).toEqual([
      "brake_fluid:overdue",
      "oil_change:due_soon",
      "coolant:no_record",
      "general_inspection:ok",
    ]);
  });

  it("orders overdue rows by how far past due they are (nearest due first)", () => {
    const sorted = buildServiceStatusRows({
      intervals: [ivl("brake_fluid", 60000, 36), ivl("oil_change", 8000, 6)],
      maintenance: [
        entry({ serviceKey: "brake_fluid", serviceType: "fluids", odometerKm: 1000, performedOn: "2020-01-01" }),
        entry({ serviceKey: "oil_change", odometerKm: 52100, performedOn: "2026-06-03" }),
      ],
      rotations: [],
      currentKm,
      today,
    });
    // brake fluid is overdue by far more of its interval than the oil change
    expect(sorted.map((r) => r.interval.serviceKey)).toEqual(["brake_fluid", "oil_change"]);
  });

  it("keeps catalog order for equal rows", () => {
    const sorted = buildServiceStatusRows({
      intervals: [ivl("coolant", 120000, 60), ivl("brake_fluid", 60000, 36), ivl("oil_change", 8000, 6)],
      maintenance: [],
      rotations: [],
      currentKm,
      today,
    });
    expect(sorted.map((r) => r.interval.serviceKey)).toEqual(["oil_change", "brake_fluid", "coolant"]);
  });
});
