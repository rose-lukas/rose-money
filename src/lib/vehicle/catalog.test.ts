import { describe, expect, it } from "vitest";
import {
  DEFAULT_SERVICE_INTERVALS,
  DUE_SOON_DAYS,
  DUE_SOON_KM_FRACTION,
  MAINTENANCE_TYPES,
  SERVICE_CATALOG,
  deriveServiceType,
  getCatalogEntry,
  isLoggableServiceKey,
  isMaintenanceType,
  keysSatisfying,
  serviceChipGroups,
  serviceLabel,
} from "./catalog";

describe("deriveServiceType", () => {
  it("derives the type from the key", () => {
    expect(deriveServiceType("oil_change")).toBe("oil_change");
    expect(deriveServiceType("brake_pads")).toBe("brakes");
    expect(deriveServiceType("brake_inspection")).toBe("brakes");
    expect(deriveServiceType("coolant")).toBe("fluids");
    expect(deriveServiceType("battery_check")).toBe("inspection");
    expect(deriveServiceType("spark_plugs")).toBe("other");
    expect(deriveServiceType("repair")).toBe("repair");
    expect(deriveServiceType("other")).toBe("other");
  });

  it("returns null for unknown keys and for tire_rotation", () => {
    expect(deriveServiceType("nope")).toBeNull();
    expect(deriveServiceType("")).toBeNull();
    expect(deriveServiceType("tire_rotation")).toBeNull();
    expect(deriveServiceType("constructor")).toBeNull();
  });
});

describe("isLoggableServiceKey", () => {
  it("excludes tire_rotation and unknown keys", () => {
    expect(isLoggableServiceKey("oil_change")).toBe(true);
    expect(isLoggableServiceKey("tire_rotation")).toBe(false);
    expect(isLoggableServiceKey("bogus")).toBe(false);
  });
});

describe("catalog integrity", () => {
  it("has unique keys", () => {
    const keys = SERVICE_CATALOG.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("only uses the six DB-allowed service types", () => {
    for (const entry of SERVICE_CATALOG) {
      if (entry.type !== null) expect(isMaintenanceType(entry.type)).toBe(true);
    }
    expect([...MAINTENANCE_TYPES].sort()).toEqual(
      ["oil_change", "brakes", "fluids", "repair", "inspection", "other"].sort()
    );
  });

  it("credits only reference catalog keys", () => {
    for (const entry of SERVICE_CATALOG) {
      for (const credited of entry.credits ?? []) {
        expect(getCatalogEntry(credited)).not.toBeNull();
      }
    }
  });

  it("only tire_rotation is sourced from rotations", () => {
    const rotations = SERVICE_CATALOG.filter((e) => e.source === "rotations").map((e) => e.key);
    expect(rotations).toEqual(["tire_rotation"]);
  });
});

describe("DEFAULT_SERVICE_INTERVALS", () => {
  it("has the 12 addendum defaults", () => {
    expect(DEFAULT_SERVICE_INTERVALS).toHaveLength(12);
  });

  it("matches the AD-5 table", () => {
    const byKey = Object.fromEntries(DEFAULT_SERVICE_INTERVALS.map((d) => [d.serviceKey, d]));
    expect(byKey.oil_change).toEqual({ serviceKey: "oil_change", intervalKm: 8000, intervalMonths: 6 });
    expect(byKey.tire_rotation).toEqual({ serviceKey: "tire_rotation", intervalKm: 8000, intervalMonths: 6 });
    expect(byKey.brake_inspection).toMatchObject({ intervalKm: 16000, intervalMonths: 12 });
    expect(byKey.brake_fluid).toMatchObject({ intervalKm: 60000, intervalMonths: 36 });
    expect(byKey.transmission_fluid).toMatchObject({ intervalKm: 100000, intervalMonths: 60 });
    expect(byKey.coolant).toMatchObject({ intervalKm: 120000, intervalMonths: 60 });
    expect(byKey.general_inspection).toMatchObject({ intervalKm: 20000, intervalMonths: 12 });
    expect(byKey.battery_check).toEqual({ serviceKey: "battery_check", intervalKm: null, intervalMonths: 24 });
    expect(byKey.cabin_air_filter).toMatchObject({ intervalKm: 20000, intervalMonths: 12 });
    expect(byKey.engine_air_filter).toMatchObject({ intervalKm: 40000, intervalMonths: 24 });
    expect(byKey.wiper_blades).toEqual({ serviceKey: "wiper_blades", intervalKm: null, intervalMonths: 12 });
    expect(byKey.spark_plugs).toMatchObject({ intervalKm: 100000, intervalMonths: 72 });
  });

  it("gives every default at least one dimension and a catalog key", () => {
    for (const d of DEFAULT_SERVICE_INTERVALS) {
      expect(d.intervalKm !== null || d.intervalMonths !== null).toBe(true);
      expect(getCatalogEntry(d.serviceKey)).not.toBeNull();
    }
  });
});

describe("keysSatisfying", () => {
  it("includes the key itself and keys that credit it", () => {
    expect(keysSatisfying("brake_inspection").sort()).toEqual(
      ["brake_inspection", "brake_pads", "brake_rotors"].sort()
    );
  });
  it("is just the key when nothing credits it", () => {
    expect(keysSatisfying("oil_change")).toEqual(["oil_change"]);
    expect(keysSatisfying("unknown")).toEqual(["unknown"]);
  });
});

describe("serviceLabel", () => {
  it("returns the catalog label or falls back to the key", () => {
    expect(serviceLabel("oil_change")).toBe("Oil & filter");
    expect(serviceLabel("retired_key")).toBe("retired_key");
  });
});

describe("serviceChipGroups", () => {
  it("groups loggable services by type in display order and never lists tire_rotation", () => {
    const groups = serviceChipGroups();
    expect(groups.map((g) => g.type)).toEqual([
      "oil_change",
      "brakes",
      "fluids",
      "inspection",
      "repair",
      "other",
    ]);
    const all = groups.flatMap((g) => g.services.map((s) => s.key));
    expect(all).not.toContain("tire_rotation");
    expect(all).toContain("oil_change");
    expect(groups.find((g) => g.type === "oil_change")?.services).toEqual([
      { key: "oil_change", label: "Oil & filter" },
    ]);
  });
});

describe("thresholds", () => {
  it("are the AD-6 values", () => {
    expect(DUE_SOON_KM_FRACTION).toBe(0.1);
    expect(DUE_SOON_DAYS).toBe(30);
  });
});
