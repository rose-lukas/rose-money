import { describe, expect, it } from "vitest";
import {
  MAX_COST_CAD,
  MAX_INTERVAL_MONTHS,
  MAX_ODOMETER_KM,
  MAX_TREAD_MM,
  NOTES_MAX,
  TEXT_MAX,
  parseCostCad,
  parseKm,
  parseTreadMm,
  validateExpense,
  validateInterval,
  validateMaintenanceEntry,
  validateNewInterval,
  validateNewVehicle,
  validatePart,
  validateRotation,
  validateTireMount,
  validateTireSet,
  validateTreadReading,
  validateVehicleDetails,
} from "./validation";

const ctx = { currentYear: 2026 };

describe("parseKm", () => {
  it("parses plain integers", () => {
    expect(parseKm("61350")).toEqual({ ok: true, value: 61350 });
    expect(parseKm("0")).toEqual({ ok: true, value: 0 });
  });

  it("accepts thousands separators and surrounding whitespace", () => {
    expect(parseKm(" 61,350 ")).toEqual({ ok: true, value: 61350 });
    expect(parseKm("61 350")).toEqual({ ok: true, value: 61350 });
  });

  it("rejects empty and missing values", () => {
    expect(parseKm("")).toMatchObject({ ok: false });
    expect(parseKm("   ")).toMatchObject({ ok: false });
    expect(parseKm(null)).toMatchObject({ ok: false });
    expect(parseKm(undefined)).toMatchObject({ ok: false });
  });

  it("rejects negatives, decimals and non-numbers", () => {
    expect(parseKm("-5")).toMatchObject({ ok: false });
    expect(parseKm("61350.5")).toMatchObject({ ok: false });
    expect(parseKm("abc")).toMatchObject({ ok: false });
    expect(parseKm("1e5")).toMatchObject({ ok: false });
  });

  it("rejects values above the maximum", () => {
    expect(parseKm(String(MAX_ODOMETER_KM))).toEqual({ ok: true, value: MAX_ODOMETER_KM });
    expect(parseKm(String(MAX_ODOMETER_KM + 1))).toMatchObject({ ok: false });
  });

  it("only treats , or space as a thousands separator when it groups by three (no silent 61,35 -> 6135)", () => {
    expect(parseKm("1,234,567")).toEqual({ ok: true, value: 1234567 });
    expect(parseKm("61\u202f350")).toEqual({ ok: true, value: 61350 });
    expect(parseKm("61,35")).toMatchObject({ ok: false });
    expect(parseKm("6,1350")).toMatchObject({ ok: false });
    expect(parseKm("6 1350")).toMatchObject({ ok: false });
    expect(parseKm("61,,350")).toMatchObject({ ok: false });
    expect(parseKm(",350")).toMatchObject({ ok: false });
  });
});

describe("validateVehicleDetails", () => {
  const valid = { make: " Kia ", model: "Carnival", year: "2022", plate: "", vin: "" };

  it("trims, and turns blank optional fields into null", () => {
    expect(validateVehicleDetails(valid, ctx)).toEqual({
      ok: true,
      value: { make: "Kia", model: "Carnival", year: 2022, plate: null, vin: null },
    });
  });

  it("uppercases plate and VIN", () => {
    const r = validateVehicleDetails({ ...valid, plate: "abcd 123", vin: "kndmb5c1xn6123456" }, ctx);
    expect(r).toMatchObject({
      ok: true,
      value: { plate: "ABCD 123", vin: "KNDMB5C1XN6123456" },
    });
  });

  it("requires make, model and year", () => {
    const r = validateVehicleDetails({ make: " ", model: "", year: "", plate: "", vin: "" }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["make", "model", "year"]);
  });

  it("bounds the year between 1900 and next year", () => {
    expect(validateVehicleDetails({ ...valid, year: "1899" }, ctx).ok).toBe(false);
    expect(validateVehicleDetails({ ...valid, year: "1900" }, ctx).ok).toBe(true);
    expect(validateVehicleDetails({ ...valid, year: "2027" }, ctx).ok).toBe(true);
    expect(validateVehicleDetails({ ...valid, year: "2028" }, ctx).ok).toBe(false);
    expect(validateVehicleDetails({ ...valid, year: "20x2" }, ctx).ok).toBe(false);
    expect(validateVehicleDetails({ ...valid, year: "2022.5" }, ctx).ok).toBe(false);
  });

  it("enforces text length limits", () => {
    expect(validateVehicleDetails({ ...valid, make: "k".repeat(201) }, ctx).ok).toBe(false);
    expect(validateVehicleDetails({ ...valid, model: "m".repeat(200) }, ctx).ok).toBe(true);
    expect(validateVehicleDetails({ ...valid, plate: "p".repeat(21) }, ctx).ok).toBe(false);
    expect(validateVehicleDetails({ ...valid, vin: "1".repeat(18) }, ctx).ok).toBe(false);
  });

  it("rejects VINs with characters outside A-Z and 0-9", () => {
    const r = validateVehicleDetails({ ...valid, vin: "KND-MB5C1" }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.vin).toBeDefined();
  });
});

describe("validateNewVehicle", () => {
  const valid = {
    make: "Kia",
    model: "Carnival",
    year: "2022",
    plate: "",
    vin: "",
    odometer: "61,200",
  };

  it("adds the starting odometer", () => {
    expect(validateNewVehicle(valid, ctx)).toEqual({
      ok: true,
      value: {
        make: "Kia",
        model: "Carnival",
        year: 2022,
        plate: null,
        vin: null,
        initialOdometerKm: 61200,
      },
    });
  });

  it("rejects a missing or negative odometer alongside other errors", () => {
    const r = validateNewVehicle({ ...valid, odometer: "", make: "" }, ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["make", "odometer"]);
    expect(validateNewVehicle({ ...valid, odometer: "-1" }, ctx).ok).toBe(false);
  });
});

describe("parseCostCad", () => {
  it("treats blank as no cost (optional)", () => {
    expect(parseCostCad("")).toEqual({ ok: true, value: null });
    expect(parseCostCad("   ")).toEqual({ ok: true, value: null });
    expect(parseCostCad(null)).toEqual({ ok: true, value: null });
  });

  it("parses dollars and cents, tolerating $, commas and spaces", () => {
    expect(parseCostCad("78.40")).toEqual({ ok: true, value: 78.4 });
    expect(parseCostCad("$1,248.60")).toEqual({ ok: true, value: 1248.6 });
    expect(parseCostCad(" 90 ")).toEqual({ ok: true, value: 90 });
    expect(parseCostCad("0")).toEqual({ ok: true, value: 0 });
    expect(parseCostCad("12.5")).toEqual({ ok: true, value: 12.5 });
  });

  it("rejects negatives with a specific message", () => {
    const r = parseCostCad("-5");
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.error).toMatch(/negative/i);
  });

  it("rejects junk, more than two decimals and absurd amounts", () => {
    expect(parseCostCad("abc")).toMatchObject({ ok: false });
    expect(parseCostCad("1.234")).toMatchObject({ ok: false });
    expect(parseCostCad("1e3")).toMatchObject({ ok: false });
    expect(parseCostCad(String(MAX_COST_CAD + 1))).toMatchObject({ ok: false });
    expect(parseCostCad(String(MAX_COST_CAD))).toMatchObject({ ok: true });
  });

  it("rejects a decimal comma instead of reading 78,40 as $7,840 (a comma must group by three)", () => {
    expect(parseCostCad("78,40")).toMatchObject({ ok: false });
    expect(parseCostCad("1,24")).toMatchObject({ ok: false });
    expect(parseCostCad("1,248")).toEqual({ ok: true, value: 1248 });
    expect(parseCostCad("1,248,000.50")).toEqual({ ok: true, value: 1248000.5 });
    expect(parseCostCad(".50")).toMatchObject({ ok: false });
    expect(parseCostCad("1.2.3")).toMatchObject({ ok: false });
  });
});

describe("validateMaintenanceEntry", () => {
  const today = "2026-12-04";
  const base = {
    serviceKey: "oil_change",
    performedOn: "2026-12-04",
    odometer: "61350",
    cost: "",
    who: "diy",
    vendor: "",
    notes: "",
  };

  it("accepts the fast path (chip + odometer) and derives the type", () => {
    const r = validateMaintenanceEntry(base, { today });
    expect(r).toEqual({
      ok: true,
      value: {
        serviceKey: "oil_change",
        serviceType: "oil_change",
        performedOn: "2026-12-04",
        odometerKm: 61350,
        costCad: null,
        isDiy: true,
        vendor: null,
        notes: null,
      },
    });
  });

  it("derives the type from the key, never from input", () => {
    const r = validateMaintenanceEntry({ ...base, serviceKey: "brake_pads" }, { today });
    expect(r.ok && r.value.serviceType).toBe("brakes");
  });

  it("rejects missing, unknown and non-loggable service keys", () => {
    for (const serviceKey of ["", "bogus", "tire_rotation"]) {
      const r = validateMaintenanceEntry({ ...base, serviceKey }, { today });
      expect(r.ok).toBe(false);
      expect(!r.ok && r.errors.service_key).toBeTruthy();
    }
  });

  it("rejects future dates, accepts today and the past", () => {
    const future = validateMaintenanceEntry({ ...base, performedOn: "2026-12-05" }, { today });
    expect(!future.ok && future.errors.performed_on).toMatch(/future/i);
    expect(validateMaintenanceEntry({ ...base, performedOn: "2026-12-04" }, { today }).ok).toBe(true);
    expect(validateMaintenanceEntry({ ...base, performedOn: "2020-01-31" }, { today }).ok).toBe(true);
  });

  it("rejects missing, malformed and too-old dates", () => {
    for (const performedOn of ["", "12/04/2026", "2026-02-30", "1899-12-31"]) {
      const r = validateMaintenanceEntry({ ...base, performedOn }, { today });
      expect(r.ok).toBe(false);
      expect(!r.ok && r.errors.performed_on).toBeTruthy();
    }
  });

  it("requires a valid odometer", () => {
    for (const odometer of ["", "-1", "12.5", "abc", "10000000"]) {
      const r = validateMaintenanceEntry({ ...base, odometer }, { today });
      expect(r.ok).toBe(false);
      expect(!r.ok && r.errors.odometer).toBeTruthy();
    }
  });

  it("parses cost and rejects negative cost", () => {
    const ok = validateMaintenanceEntry({ ...base, cost: "$78.40" }, { today });
    expect(ok.ok && ok.value.costCad).toBe(78.4);
    const bad = validateMaintenanceEntry({ ...base, cost: "-1" }, { today });
    expect(!bad.ok && bad.errors.cost).toMatch(/negative/i);
  });

  it("keeps the vendor for shop jobs and drops it for DIY", () => {
    const shop = validateMaintenanceEntry({ ...base, who: "shop", vendor: "  Canadian Tire " }, { today });
    expect(shop.ok && shop.value).toMatchObject({ isDiy: false, vendor: "Canadian Tire" });

    const shopNoVendor = validateMaintenanceEntry({ ...base, who: "shop", vendor: " " }, { today });
    expect(shopNoVendor.ok && shopNoVendor.value).toMatchObject({ isDiy: false, vendor: null });

    const diy = validateMaintenanceEntry({ ...base, who: "diy", vendor: "Ignored" }, { today });
    expect(diy.ok && diy.value).toMatchObject({ isDiy: true, vendor: null });
  });

  it("defaults an unrecognised who to DIY", () => {
    const r = validateMaintenanceEntry({ ...base, who: "" }, { today });
    expect(r.ok && r.value.isDiy).toBe(true);
  });

  it("trims notes, maps blank to null and enforces length limits", () => {
    const ok = validateMaintenanceEntry({ ...base, notes: "  5W-30 synthetic  " }, { today });
    expect(ok.ok && ok.value.notes).toBe("5W-30 synthetic");

    const longNotes = validateMaintenanceEntry({ ...base, notes: "x".repeat(NOTES_MAX + 1) }, { today });
    expect(!longNotes.ok && longNotes.errors.notes).toBeTruthy();
    expect(validateMaintenanceEntry({ ...base, notes: "x".repeat(NOTES_MAX) }, { today }).ok).toBe(true);

    const longVendor = validateMaintenanceEntry(
      { ...base, who: "shop", vendor: "v".repeat(TEXT_MAX + 1) },
      { today }
    );
    expect(!longVendor.ok && longVendor.errors.vendor).toBeTruthy();
  });

  it("reports every error at once", () => {
    const r = validateMaintenanceEntry(
      { ...base, serviceKey: "", performedOn: "", odometer: "", cost: "-3" },
      { today }
    );
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(
      ["cost", "odometer", "performed_on", "service_key"]
    );
  });
});

describe("validateTireSet", () => {
  const today = "2026-12-04";
  const base = {
    season: "winter",
    brand: "Michelin",
    model: "X-Ice",
    size: "235/60R18",
    purchasedOn: "2024-10-01",
  };

  it("accepts a full set", () => {
    expect(validateTireSet(base, { today })).toEqual({
      ok: true,
      value: {
        season: "winter",
        brand: "Michelin",
        model: "X-Ice",
        size: "235/60R18",
        purchasedOn: "2024-10-01",
      },
    });
  });

  it("trims text and maps blank model / purchase date to null", () => {
    const r = validateTireSet(
      { ...base, brand: "  Michelin ", model: " ", size: " 235/60R18 ", purchasedOn: "" },
      { today }
    );
    expect(r.ok && r.value).toMatchObject({
      brand: "Michelin",
      model: null,
      size: "235/60R18",
      purchasedOn: null,
    });
  });

  it("accepts each season and rejects anything else", () => {
    for (const season of ["summer", "winter", "all_season"]) {
      expect(validateTireSet({ ...base, season }, { today }).ok).toBe(true);
    }
    for (const season of ["", "spring", "all-season"]) {
      const r = validateTireSet({ ...base, season }, { today });
      expect(!r.ok && r.errors.season).toBeTruthy();
    }
  });

  it("requires brand and size", () => {
    const r = validateTireSet({ ...base, brand: " ", size: "" }, { today });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["brand", "size"]);
  });

  it("enforces the text length limit", () => {
    const long = "x".repeat(TEXT_MAX + 1);
    const r = validateTireSet({ ...base, brand: long, model: long, size: long }, { today });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["brand", "model", "size"]);
    expect(validateTireSet({ ...base, brand: "x".repeat(TEXT_MAX) }, { today }).ok).toBe(true);
  });

  it("rejects malformed and future purchase dates; accepts today", () => {
    for (const purchasedOn of ["10/01/2024", "2026-02-30", "1899-12-31"]) {
      const r = validateTireSet({ ...base, purchasedOn }, { today });
      expect(!r.ok && r.errors.purchased_on).toBeTruthy();
    }
    const future = validateTireSet({ ...base, purchasedOn: "2026-12-05" }, { today });
    expect(!future.ok && future.errors.purchased_on).toMatch(/future/i);
    expect(validateTireSet({ ...base, purchasedOn: today }, { today }).ok).toBe(true);
  });
});

describe("parseTreadMm", () => {
  it("accepts the 0 to 30 mm range in 0.1 steps", () => {
    expect(parseTreadMm("0")).toEqual({ ok: true, value: 0 });
    expect(parseTreadMm("6.5")).toEqual({ ok: true, value: 6.5 });
    expect(parseTreadMm("8")).toEqual({ ok: true, value: 8 });
    expect(parseTreadMm("30")).toEqual({ ok: true, value: 30 });
    expect(parseTreadMm("30.0")).toEqual({ ok: true, value: 30 });
    expect(parseTreadMm(" 7,2 ")).toEqual({ ok: true, value: 7.2 });
    expect(parseTreadMm("0.1")).toEqual({ ok: true, value: 0.1 });
  });

  it("rejects blank, negative, above 30 and junk", () => {
    expect(MAX_TREAD_MM).toBe(30);
    for (const raw of ["", "  ", null, undefined, "-1", "-0.5", "30.1", "31", "abc", "1e1", "6.5mm"]) {
      expect(parseTreadMm(raw)).toMatchObject({ ok: false });
    }
  });

  it("rejects finer than 0.1 mm", () => {
    expect(parseTreadMm("6.55")).toMatchObject({ ok: false });
    expect(parseTreadMm("6.05")).toMatchObject({ ok: false });
  });
});

describe("validateTreadReading", () => {
  const today = "2026-12-04";

  it("accepts a reading", () => {
    expect(validateTreadReading({ depth: "6.5", measuredOn: "2026-12-04" }, { today })).toEqual({
      ok: true,
      value: { depthMm: 6.5, measuredOn: "2026-12-04" },
    });
  });

  it("rejects negative and above-30 depth with field errors", () => {
    for (const depth of ["-1", "30.1", "", "5.55"]) {
      const r = validateTreadReading({ depth, measuredOn: today }, { today });
      expect(!r.ok && r.errors.depth_mm).toBeTruthy();
    }
  });

  it("rejects missing, malformed and future dates", () => {
    for (const measuredOn of ["", "2026-13-01"]) {
      const r = validateTreadReading({ depth: "6", measuredOn }, { today });
      expect(!r.ok && r.errors.measured_on).toBeTruthy();
    }
    const future = validateTreadReading({ depth: "6", measuredOn: "2026-12-05" }, { today });
    expect(!future.ok && future.errors.measured_on).toMatch(/future/i);
  });

  it("allows a very low reading (informational advisory only, never blocked)", () => {
    expect(validateTreadReading({ depth: "1.6", measuredOn: today }, { today }).ok).toBe(true);
  });
});

describe("validateRotation", () => {
  const today = "2026-12-04";
  const base = {
    rotatedOn: "2026-12-04",
    odometer: "61350",
    pattern: "front_to_back",
    location: "",
    notes: "",
  };

  it("accepts the minimal rotation", () => {
    expect(validateRotation(base, { today })).toEqual({
      ok: true,
      value: {
        rotatedOn: "2026-12-04",
        odometerKm: 61350,
        pattern: "front_to_back",
        location: null,
        notes: null,
      },
    });
  });

  it("accepts every pattern and rejects unknown or missing ones", () => {
    for (const pattern of ["front_to_back", "cross", "side_to_side", "other"]) {
      expect(validateRotation({ ...base, pattern }, { today }).ok).toBe(true);
    }
    for (const pattern of ["", "diagonal"]) {
      const r = validateRotation({ ...base, pattern }, { today });
      expect(!r.ok && r.errors.pattern).toBeTruthy();
    }
  });

  it("trims location and notes and enforces limits", () => {
    const ok = validateRotation({ ...base, location: " Home ", notes: " done " }, { today });
    expect(ok.ok && ok.value).toMatchObject({ location: "Home", notes: "done" });

    const bad = validateRotation(
      { ...base, location: "l".repeat(TEXT_MAX + 1), notes: "n".repeat(NOTES_MAX + 1) },
      { today }
    );
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["location", "notes"]);
  });

  it("requires a valid odometer and a non-future date", () => {
    const r = validateRotation({ ...base, odometer: "", rotatedOn: "2026-12-05" }, { today });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["odometer", "rotated_on"]);
    const neg = validateRotation({ ...base, odometer: "-5" }, { today });
    expect(!neg.ok && neg.errors.odometer).toBeTruthy();
  });
});

describe("validateTireMount", () => {
  const today = "2026-12-04";

  it("accepts a date and odometer (install, swap or remove)", () => {
    expect(validateTireMount({ performedOn: "2026-12-04", odometer: "61,350" }, { today })).toEqual({
      ok: true,
      value: { performedOn: "2026-12-04", odometerKm: 61350 },
    });
  });

  it("rejects bad dates and odometers with field errors", () => {
    const r = validateTireMount({ performedOn: "2026-12-05", odometer: "abc" }, { today });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["odometer", "performed_on"]);
    const blank = validateTireMount({ performedOn: "", odometer: "" }, { today });
    expect(!blank.ok && Object.keys(blank.errors).sort()).toEqual(["odometer", "performed_on"]);
  });
});

describe("validateInterval (FR-14)", () => {
  it("accepts km only", () => {
    expect(validateInterval({ km: "8,000", months: "" })).toEqual({
      ok: true,
      value: { intervalKm: 8000, intervalMonths: null },
    });
  });

  it("accepts months only", () => {
    expect(validateInterval({ km: "", months: "24" })).toEqual({
      ok: true,
      value: { intervalKm: null, intervalMonths: 24 },
    });
  });

  it("accepts both", () => {
    expect(validateInterval({ km: "10000", months: " 6 " })).toEqual({
      ok: true,
      value: { intervalKm: 10000, intervalMonths: 6 },
    });
  });

  it("rejects neither", () => {
    const r = validateInterval({ km: "", months: "  " });
    expect(!r.ok && Object.keys(r.errors)).toEqual(["interval"]);
    expect(!r.ok && r.errors.interval).toMatch(/distance|km/i);
  });

  it("rejects zero, negatives, decimals and non-numbers", () => {
    for (const bad of ["0", "-5", "1.5", "abc", "8k"]) {
      const km = validateInterval({ km: bad, months: "6" });
      expect(!km.ok && km.errors.interval_km).toBeTruthy();
      const months = validateInterval({ km: "8000", months: bad });
      expect(!months.ok && months.errors.interval_months).toBeTruthy();
    }
  });

  it("does not turn a bad value into 'neither' (the field error stands alone)", () => {
    const r = validateInterval({ km: "0", months: "" });
    expect(!r.ok && Object.keys(r.errors)).toEqual(["interval_km"]);
  });

  it("rejects a misplaced thousands separator instead of reading 8,00 as 800", () => {
    const r = validateInterval({ km: "8,00", months: "" });
    expect(!r.ok && r.errors.interval_km).toBeTruthy();
  });

  it("enforces upper bounds", () => {
    expect(validateInterval({ km: String(MAX_ODOMETER_KM), months: "" }).ok).toBe(true);
    expect(validateInterval({ km: String(MAX_ODOMETER_KM + 1), months: "" }).ok).toBe(false);
    expect(validateInterval({ km: "", months: String(MAX_INTERVAL_MONTHS) }).ok).toBe(true);
    expect(validateInterval({ km: "", months: String(MAX_INTERVAL_MONTHS + 1) }).ok).toBe(false);
  });
});

describe("validateNewInterval", () => {
  it("accepts a catalog key with a valid interval", () => {
    expect(validateNewInterval({ serviceKey: "brake_pads", km: "40000", months: "" })).toEqual({
      ok: true,
      value: { serviceKey: "brake_pads", intervalKm: 40000, intervalMonths: null },
    });
  });

  it("rejects a missing or unknown key", () => {
    const missing = validateNewInterval({ serviceKey: "", km: "1000", months: "" });
    expect(!missing.ok && missing.errors.service_key).toBeTruthy();
    const unknown = validateNewInterval({ serviceKey: "flux_capacitor", km: "1000", months: "" });
    expect(!unknown.ok && unknown.errors.service_key).toBeTruthy();
  });

  it("reports key and interval errors together", () => {
    const r = validateNewInterval({ serviceKey: "", km: "", months: "" });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["interval", "service_key"]);
  });
});

describe("validatePart", () => {
  const today = "2026-12-04";
  const entryId = "0b1f6c0e-2c1d-4c58-9f3c-6f1d2a9d4e11";
  const base = {
    category: "battery",
    brand: "Interstate",
    model: "",
    partNumber: "",
    installedOn: "2026-12-01",
    odometer: "",
    cost: "",
    vendor: "",
    notes: "",
    maintenanceEntryId: "",
  };

  it("accepts the minimum: category, brand and install date", () => {
    expect(validatePart(base, { today })).toEqual({
      ok: true,
      value: {
        category: "battery",
        brand: "Interstate",
        model: null,
        partNumber: null,
        installedOn: "2026-12-01",
        installedOdometerKm: null,
        costCad: null,
        vendor: null,
        notes: null,
        maintenanceEntryId: null,
      },
    });
  });

  it("trims and keeps every optional field when given", () => {
    const r = validatePart(
      {
        category: "wipers",
        brand: "  Bosch ",
        model: " ICON ",
        partNumber: " 26A ",
        installedOn: today,
        odometer: "61,350",
        cost: "$24.99",
        vendor: " Canadian Tire ",
        notes: " front pair ",
        maintenanceEntryId: entryId,
      },
      { today }
    );
    expect(r).toEqual({
      ok: true,
      value: {
        category: "wipers",
        brand: "Bosch",
        model: "ICON",
        partNumber: "26A",
        installedOn: today,
        installedOdometerKm: 61350,
        costCad: 24.99,
        vendor: "Canadian Tire",
        notes: "front pair",
        maintenanceEntryId: entryId,
      },
    });
  });

  it("requires a known category and a brand", () => {
    const r = validatePart({ ...base, category: "", brand: "  " }, { today });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["brand", "category"]);
    const unknown = validatePart({ ...base, category: "spoiler" }, { today });
    expect(!unknown.ok && unknown.errors.category).toBeTruthy();
  });

  it("rejects a missing, malformed or future install date", () => {
    for (const installedOn of ["", "2026-02-30", "2026-12-05", "1800-01-01"]) {
      const r = validatePart({ ...base, installedOn }, { today });
      expect(!r.ok && r.errors.installed_on).toBeTruthy();
    }
    expect(validatePart({ ...base, installedOn: today }, { today }).ok).toBe(true);
  });

  it("treats the odometer as optional but validates it when present", () => {
    expect(validatePart({ ...base, odometer: "" }, { today }).ok).toBe(true);
    const bad = validatePart({ ...base, odometer: "12.5" }, { today });
    expect(!bad.ok && bad.errors.odometer).toBeTruthy();
    const neg = validatePart({ ...base, odometer: "-1" }, { today });
    expect(!neg.ok && neg.errors.odometer).toBeTruthy();
  });

  it("validates the optional cost", () => {
    const bad = validatePart({ ...base, cost: "12.345" }, { today });
    expect(!bad.ok && bad.errors.cost).toBeTruthy();
  });

  it("enforces text length limits", () => {
    const long = "x".repeat(TEXT_MAX + 1);
    const r = validatePart(
      { ...base, brand: long, model: long, partNumber: long, vendor: long, notes: "y".repeat(NOTES_MAX + 1) },
      { today }
    );
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual([
      "brand",
      "model",
      "notes",
      "part_number",
      "vendor",
    ]);
  });

  it("rejects a malformed maintenance entry id", () => {
    const r = validatePart({ ...base, maintenanceEntryId: "not-a-uuid" }, { today });
    expect(!r.ok && r.errors.maintenance_entry_id).toBeTruthy();
  });
});

describe("validateExpense", () => {
  const today = "2026-12-04";
  const base = { category: "tools", amount: "42.50", spentOn: "2026-12-01", vendor: "", notes: "" };

  it("accepts a standalone expense", () => {
    expect(validateExpense(base, { today })).toEqual({
      ok: true,
      value: { category: "tools", amountCad: 42.5, spentOn: "2026-12-01", vendor: null, notes: null },
    });
  });

  it("allows every ledger category, including maintenance and parts (UX §6.5 assumption)", () => {
    for (const category of ["maintenance", "parts", "repair", "tools", "other"]) {
      expect(validateExpense({ ...base, category }, { today }).ok).toBe(true);
    }
    const r = validateExpense({ ...base, category: "fuel" }, { today });
    expect(!r.ok && r.errors.category).toBeTruthy();
  });

  it("requires a positive amount (a $0.00 row would not appear in the ledger)", () => {
    for (const amount of ["", "0", "0.00", "-5", "abc", "1.234"]) {
      const r = validateExpense({ ...base, amount }, { today });
      expect(!r.ok && r.errors.amount).toBeTruthy();
    }
    expect(validateExpense({ ...base, amount: "0.01" }, { today }).ok).toBe(true);
    const huge = validateExpense({ ...base, amount: String(MAX_COST_CAD + 1) }, { today });
    expect(!huge.ok && huge.errors.amount).toBeTruthy();
  });

  it("rejects missing, malformed and future dates", () => {
    for (const spentOn of ["", "2026-13-01", "2026-12-05"]) {
      const r = validateExpense({ ...base, spentOn }, { today });
      expect(!r.ok && r.errors.spent_on).toBeTruthy();
    }
  });

  it("trims optional text and enforces limits", () => {
    const ok = validateExpense({ ...base, vendor: " Home Depot ", notes: " socket set " }, { today });
    expect(ok).toMatchObject({ ok: true, value: { vendor: "Home Depot", notes: "socket set" } });
    const r = validateExpense(
      { ...base, vendor: "x".repeat(TEXT_MAX + 1), notes: "y".repeat(NOTES_MAX + 1) },
      { today }
    );
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["notes", "vendor"]);
  });
});
