import { describe, expect, it } from "vitest";
import {
  PART_CATEGORIES,
  buildPartChain,
  checkPartInstallBounds,
  filterParts,
  isPartCategory,
  maintenanceLinkLabel,
  parsePartsFilter,
  partCategoryLabel,
  partLabel,
  partLifetimeKm,
  partRpcErrorMessage,
} from "./parts";
import type { MaintenanceEntry, Part } from "./types";

let seq = 0;

function part(overrides: Partial<Part> = {}): Part {
  seq += 1;
  return {
    id: `p${seq}`,
    vehicleId: "v1",
    category: "battery",
    brand: "Interstate",
    model: null,
    partNumber: null,
    installedOn: "2024-03-03",
    installedOdometerKm: 38000,
    status: "installed",
    replacedOn: null,
    replacedOdometerKm: null,
    replacesPartId: null,
    maintenanceEntryId: null,
    costCad: null,
    vendor: null,
    notes: null,
    createdAt: "2024-03-03T12:00:00+00:00",
    ...overrides,
  };
}

describe("part categories", () => {
  it("lists the UX §6.4 categories and recognises only those", () => {
    expect(PART_CATEGORIES).toEqual([
      "battery",
      "brakes",
      "filter",
      "tire_hardware",
      "lighting",
      "wipers",
      "belts",
      "fluids",
      "other",
    ]);
    expect(isPartCategory("battery")).toBe(true);
    expect(isPartCategory("spoiler")).toBe(false);
    expect(isPartCategory(undefined)).toBe(false);
  });

  it("labels known keys and falls back to the raw key", () => {
    expect(partCategoryLabel("tire_hardware")).toBe("Tire hardware");
    expect(partCategoryLabel("mystery")).toBe("mystery");
  });
});

describe("partLabel", () => {
  it("is brand, then model when there is one", () => {
    expect(partLabel({ brand: "Bosch", model: "ICON" })).toBe("Bosch ICON");
    expect(partLabel({ brand: "Bosch", model: null })).toBe("Bosch");
  });
});

describe("partLifetimeKm", () => {
  it("is replaced odometer minus installed odometer for a replaced part", () => {
    expect(
      partLifetimeKm(
        part({ status: "replaced", installedOdometerKm: 38000, replacedOdometerKm: 60500 })
      )
    ).toBe(22500);
  });

  it("is null when the install odometer is missing", () => {
    expect(
      partLifetimeKm(part({ status: "replaced", installedOdometerKm: null, replacedOdometerKm: 60500 }))
    ).toBeNull();
  });

  it("is null when the replaced odometer is missing", () => {
    expect(
      partLifetimeKm(part({ status: "replaced", installedOdometerKm: 38000, replacedOdometerKm: null }))
    ).toBeNull();
  });

  it("uses the current odometer for an installed part (so far)", () => {
    expect(partLifetimeKm(part({ installedOdometerKm: 38000 }), 61350)).toBe(23350);
  });

  it("is null for an installed part when no current odometer is given", () => {
    expect(partLifetimeKm(part({ installedOdometerKm: 38000 }))).toBeNull();
  });

  it("never goes negative", () => {
    expect(partLifetimeKm(part({ installedOdometerKm: 70000 }), 61350)).toBe(0);
    expect(
      partLifetimeKm(part({ status: "replaced", installedOdometerKm: 70000, replacedOdometerKm: 60000 }))
    ).toBe(0);
  });

  it("is 0 for a part replaced at the same reading", () => {
    expect(
      partLifetimeKm(part({ status: "replaced", installedOdometerKm: 5, replacedOdometerKm: 5 }))
    ).toBe(0);
  });
});

describe("buildPartChain", () => {
  it("returns [] for an unknown part", () => {
    expect(buildPartChain([part()], "nope", 70000)).toEqual([]);
  });

  it("is a single current node for a part that never replaced or was replaced", () => {
    const only = part({ id: "a" });
    const chain = buildPartChain([only], "a", 61350);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({ part: only, isCurrent: true, ongoing: true, lifetimeKm: 23350 });
  });

  it("orders oldest to newest and marks the requested part current", () => {
    const first = part({
      id: "a",
      installedOn: "2019-01-01",
      installedOdometerKm: 10000,
      status: "replaced",
      replacedOn: "2022-01-01",
      replacedOdometerKm: 40000,
    });
    const second = part({
      id: "b",
      installedOn: "2022-01-01",
      installedOdometerKm: 40000,
      status: "replaced",
      replacedOn: "2025-02-02",
      replacedOdometerKm: 62500,
      replacesPartId: "a",
    });
    const third = part({
      id: "c",
      installedOn: "2025-02-02",
      installedOdometerKm: 62500,
      replacesPartId: "b",
    });
    // Input order is deliberately scrambled.
    const all = [third, first, second, part({ id: "unrelated" })];

    for (const focus of ["a", "b", "c"]) {
      const chain = buildPartChain(all, focus, 70000);
      expect(chain.map((n) => n.part.id)).toEqual(["a", "b", "c"]);
      expect(chain.filter((n) => n.isCurrent).map((n) => n.part.id)).toEqual([focus]);
    }

    const chain = buildPartChain(all, "b", 70000);
    expect(chain.map((n) => n.lifetimeKm)).toEqual([30000, 22500, 7500]);
    expect(chain.map((n) => n.ongoing)).toEqual([false, false, true]);
  });

  it("gives a null lifetime for a node with a missing odometer", () => {
    const old = part({
      id: "a",
      installedOdometerKm: null,
      status: "replaced",
      replacedOn: "2025-01-01",
      replacedOdometerKm: 50000,
    });
    const next = part({ id: "b", replacesPartId: "a", installedOdometerKm: 50000 });
    const chain = buildPartChain([old, next], "b", 60000);
    expect(chain[0].lifetimeKm).toBeNull();
    expect(chain[1].lifetimeKm).toBe(10000);
  });

  it("survives a corrupt cycle without looping forever", () => {
    const a = part({ id: "a", replacesPartId: "b" });
    const b = part({ id: "b", replacesPartId: "a" });
    const chain = buildPartChain([a, b], "a", 1);
    expect(chain.length).toBeLessThanOrEqual(2);
    expect(new Set(chain.map((n) => n.part.id)).size).toBe(chain.length);
  });
});

describe("filterParts / parsePartsFilter", () => {
  const installed = part({ id: "i", category: "battery" });
  const replaced = part({ id: "r", category: "wipers", status: "replaced", replacedOn: "2025-01-01" });
  const other = part({ id: "i2", category: "wipers" });
  const all = [installed, replaced, other];

  it("filters by status", () => {
    expect(filterParts(all, { status: "installed", category: null }).map((p) => p.id)).toEqual([
      "i",
      "i2",
    ]);
    expect(filterParts(all, { status: "replaced", category: null }).map((p) => p.id)).toEqual(["r"]);
    expect(filterParts(all, { status: "all", category: null })).toHaveLength(3);
  });

  it("combines status with category", () => {
    expect(filterParts(all, { status: "all", category: "wipers" }).map((p) => p.id)).toEqual([
      "r",
      "i2",
    ]);
    expect(filterParts(all, { status: "installed", category: "wipers" }).map((p) => p.id)).toEqual([
      "i2",
    ]);
  });

  it("defaults the status to installed and ignores unknown values", () => {
    expect(parsePartsFilter(undefined, undefined)).toEqual({ status: "installed", category: null });
    expect(parsePartsFilter("bogus", "spoiler")).toEqual({ status: "installed", category: null });
    expect(parsePartsFilter("replaced", "belts")).toEqual({ status: "replaced", category: "belts" });
    expect(parsePartsFilter("all", "")).toEqual({ status: "all", category: null });
  });
});

describe("checkPartInstallBounds", () => {
  const none = { predecessor: null, replacedOn: null, replacedOdometerKm: null };

  it("accepts anything when nothing constrains the part", () => {
    expect(checkPartInstallBounds({ installedOn: "2020-01-01", installedOdometerKm: null }, none)).toEqual({
      ok: true,
    });
  });

  it("rejects a date before the part it replaces", () => {
    const result = checkPartInstallBounds(
      { installedOn: "2024-01-01", installedOdometerKm: 40000 },
      { ...none, predecessor: { installedOn: "2024-03-03", installedOdometerKm: 38000 } }
    );
    expect(result).toMatchObject({ ok: false, field: "installed_on" });
  });

  it("rejects an odometer below the part it replaces, only when both are known", () => {
    const predecessor = { installedOn: "2024-03-03", installedOdometerKm: 38000 };
    expect(
      checkPartInstallBounds(
        { installedOn: "2024-04-01", installedOdometerKm: 37000 },
        { ...none, predecessor }
      )
    ).toMatchObject({ ok: false, field: "odometer" });
    expect(
      checkPartInstallBounds(
        { installedOn: "2024-04-01", installedOdometerKm: null },
        { ...none, predecessor }
      )
    ).toEqual({ ok: true });
    expect(
      checkPartInstallBounds(
        { installedOn: "2024-04-01", installedOdometerKm: 38000 },
        { ...none, predecessor: { ...predecessor, installedOdometerKm: null } }
      )
    ).toEqual({ ok: true });
  });

  it("accepts equal date and odometer (replaced the same day, same reading)", () => {
    expect(
      checkPartInstallBounds(
        { installedOn: "2024-03-03", installedOdometerKm: 38000 },
        { ...none, predecessor: { installedOn: "2024-03-03", installedOdometerKm: 38000 } }
      )
    ).toEqual({ ok: true });
  });

  it("rejects a date after the part was itself replaced", () => {
    expect(
      checkPartInstallBounds(
        { installedOn: "2025-06-01", installedOdometerKm: 38000 },
        { ...none, replacedOn: "2025-02-02", replacedOdometerKm: 62500 }
      )
    ).toMatchObject({ ok: false, field: "installed_on" });
  });

  it("rejects an odometer above the one it was replaced at", () => {
    expect(
      checkPartInstallBounds(
        { installedOn: "2024-03-03", installedOdometerKm: 70000 },
        { ...none, replacedOn: "2025-02-02", replacedOdometerKm: 62500 }
      )
    ).toMatchObject({ ok: false, field: "odometer" });
  });
});

describe("partRpcErrorMessage", () => {
  it("maps the named exceptions of vehicle_replace_part", () => {
    for (const code of [
      "PART_NOT_FOUND",
      "PART_ALREADY_REPLACED",
      "PART_DATE_EARLIER",
      "PART_ODO_LOWER",
      "PART_ENTRY_NOT_FOUND",
    ]) {
      expect(partRpcErrorMessage(`P0001: ${code}`)).toEqual(expect.any(String));
    }
  });

  it("returns null for unknown or missing messages", () => {
    expect(partRpcErrorMessage("connection reset")).toBeNull();
    expect(partRpcErrorMessage(null)).toBeNull();
    expect(partRpcErrorMessage(undefined)).toBeNull();
  });
});

describe("maintenanceLinkLabel", () => {
  it("is date, service and odometer", () => {
    const entry = {
      performedOn: "2026-12-04",
      serviceKey: "oil_change",
      odometerKm: 61350,
    } as MaintenanceEntry;
    expect(maintenanceLinkLabel(entry)).toBe("Dec 4, 2026 · Oil & filter · 61,350\u202fkm");
  });
});
