import { describe, expect, it } from "vitest";
import { ARCHIVED_VEHICLE_ERROR, vehicleWriteError } from "./archive";

describe("vehicleWriteError", () => {
  it("allows writes for an active vehicle", () => {
    expect(vehicleWriteError({ archivedAt: null })).toBeNull();
  });

  it("rejects an archived vehicle with a friendly message", () => {
    const result = vehicleWriteError({ archivedAt: "2026-12-01T00:00:00+00:00" });
    expect(result).toEqual({ error: ARCHIVED_VEHICLE_ERROR });
    expect(ARCHIVED_VEHICLE_ERROR).toMatch(/archived/i);
  });

  it("rejects a missing vehicle with the same message", () => {
    expect(vehicleWriteError(null)).toEqual({ error: ARCHIVED_VEHICLE_ERROR });
  });
});
