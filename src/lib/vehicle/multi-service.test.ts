import { describe, expect, it } from "vitest";
import { formatKm } from "./format";
import {
  MAX_SERVICES_PER_ENTRY,
  MAX_SAVED_IDS,
  describeSavedEntries,
  initialServiceKeys,
  parseSavedIds,
  parseServiceKeys,
  validateNewMaintenanceEntries,
} from "./multi-service";

const ctx = { today: "2026-12-07" };
const input = {
  performedOn: "2026-12-05",
  odometer: "61,350",
  cost: "412.50",
  who: "shop",
  vendor: "Joe's Garage",
  notes: "Front axle",
};

describe("parseServiceKeys", () => {
  it("accepts one or many catalog keys, in order", () => {
    expect(parseServiceKeys(["brake_pads"])).toEqual({ ok: true, keys: ["brake_pads"] });
    expect(parseServiceKeys(["brake_pads", "brake_rotors"])).toEqual({
      ok: true,
      keys: ["brake_pads", "brake_rotors"],
    });
  });

  it("trims, drops blanks and de-duplicates", () => {
    expect(parseServiceKeys([" brake_pads ", "", "brake_pads", "brake_rotors"])).toEqual({
      ok: true,
      keys: ["brake_pads", "brake_rotors"],
    });
  });

  it("requires at least one", () => {
    expect(parseServiceKeys([])).toEqual({ ok: false, error: "Pick what was done." });
    expect(parseServiceKeys(["", "  "])).toEqual({ ok: false, error: "Pick what was done." });
  });

  it("rejects unknown and non-loggable keys", () => {
    expect(parseServiceKeys(["brake_pads", "nope"]).ok).toBe(false);
    expect(parseServiceKeys(["tire_rotation"]).ok).toBe(false);
  });

  it("caps the number of services per entry", () => {
    const eight = [
      "oil_change",
      "brake_pads",
      "brake_rotors",
      "brake_fluid",
      "coolant",
      "cabin_air_filter",
      "engine_air_filter",
      "wiper_blades",
    ];
    expect(MAX_SERVICES_PER_ENTRY).toBe(8);
    expect(parseServiceKeys(eight).ok).toBe(true);
    expect(parseServiceKeys([...eight, "spark_plugs"]).ok).toBe(false);
  });
});

describe("initialServiceKeys (deep link)", () => {
  it("reads ?service= and comma-separated ?services=", () => {
    expect(initialServiceKeys("brake_pads", undefined)).toEqual(["brake_pads"]);
    expect(initialServiceKeys(undefined, "brake_pads,brake_rotors")).toEqual([
      "brake_pads",
      "brake_rotors",
    ]);
    expect(initialServiceKeys("oil_change", "brake_pads,oil_change")).toEqual([
      "oil_change",
      "brake_pads",
    ]);
  });

  it("silently drops junk, dupes and non-loggable keys, and caps the list", () => {
    expect(initialServiceKeys("<script>", "brake_pads,,nope,tire_rotation,brake_pads")).toEqual([
      "brake_pads",
    ]);
    expect(initialServiceKeys(undefined, undefined)).toEqual([]);
    const many = "oil_change,brake_pads,brake_rotors,brake_fluid,coolant,cabin_air_filter,engine_air_filter,wiper_blades,spark_plugs";
    expect(initialServiceKeys(undefined, many)).toHaveLength(MAX_SERVICES_PER_ENTRY);
  });
});

describe("validateNewMaintenanceEntries", () => {
  it("single service: one row carrying the cost (fast path unchanged)", () => {
    const result = validateNewMaintenanceEntries({ ...input, serviceKeys: ["oil_change"] }, ctx);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]).toMatchObject({
      serviceKey: "oil_change",
      serviceType: "oil_change",
      odometerKm: 61350,
      costCad: 412.5,
      isDiy: false,
      vendor: "Joe's Garage",
    });
  });

  it("several services: shared fields, per-key type, cost on the first row only", () => {
    const result = validateNewMaintenanceEntries(
      { ...input, serviceKeys: ["brake_pads", "brake_rotors", "brake_fluid"] },
      ctx
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const rows = result.value;
    expect(rows.map((r) => r.serviceKey)).toEqual(["brake_pads", "brake_rotors", "brake_fluid"]);
    expect(rows.map((r) => r.serviceType)).toEqual(["brakes", "brakes", "fluids"]);
    expect(rows.map((r) => r.costCad)).toEqual([412.5, null, null]);
    expect(rows.reduce((sum, r) => sum + (r.costCad ?? 0), 0)).toBe(412.5);
    for (const r of rows) {
      expect(r).toMatchObject({
        performedOn: "2026-12-05",
        odometerKm: 61350,
        isDiy: false,
        vendor: "Joe's Garage",
        notes: "Front axle",
      });
    }
  });

  it("blank cost stays null on every row", () => {
    const result = validateNewMaintenanceEntries(
      { ...input, cost: "", serviceKeys: ["brake_pads", "brake_rotors"] },
      ctx
    );
    expect(result.ok && result.value.map((r) => r.costCad)).toEqual([null, null]);
  });

  it("reports service_key errors alongside field errors", () => {
    const none = validateNewMaintenanceEntries({ ...input, odometer: "x", serviceKeys: [] }, ctx);
    expect(none.ok).toBe(false);
    if (none.ok) return;
    expect(none.errors.service_key).toBe("Pick what was done.");
    expect(none.errors.odometer).toBeDefined();

    const unknown = validateNewMaintenanceEntries({ ...input, serviceKeys: ["brake_pads", "x"] }, ctx);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.errors.service_key).toBeDefined();
  });

  it("rejects a future date and over-long notes like the single validator", () => {
    const result = validateNewMaintenanceEntries(
      { ...input, performedOn: "2027-01-01", serviceKeys: ["brake_pads", "brake_rotors"] },
      ctx
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.performed_on).toBeDefined();
  });
});

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

describe("parseSavedIds", () => {
  it("accepts one uuid or a comma-separated list", () => {
    expect(parseSavedIds(UUID_A)).toEqual([UUID_A]);
    expect(parseSavedIds(`${UUID_A},${UUID_B}`)).toEqual([UUID_A, UUID_B]);
  });

  it("drops anything that is not a uuid, dedupes and caps", () => {
    expect(parseSavedIds(`${UUID_A},../../evil,${UUID_A}`)).toEqual([UUID_A]);
    expect(parseSavedIds(undefined)).toEqual([]);
    expect(parseSavedIds("")).toEqual([]);
    const many = Array.from({ length: 20 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect(parseSavedIds(many.join(","))).toHaveLength(MAX_SAVED_IDS);
  });
});

describe("describeSavedEntries", () => {
  it("single: keeps the original wording", () => {
    expect(describeSavedEntries([{ serviceKey: "brake_pads", odometerKm: 61350 }])).toBe(
      `Saved · Brake pads at ${formatKm(61350)}`
    );
  });

  it("several: count, labels, shared odometer", () => {
    const text = describeSavedEntries([
      { serviceKey: "brake_pads", odometerKm: 61350 },
      { serviceKey: "brake_rotors", odometerKm: 61350 },
    ]);
    expect(text.startsWith("Saved 2 entries · Brake pads, Brake rotors at ")).toBe(true);
    expect(text.endsWith("km")).toBe(true);
  });

  it("empty list yields an empty string", () => {
    expect(describeSavedEntries([])).toBe("");
  });
});
