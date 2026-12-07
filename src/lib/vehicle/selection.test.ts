import { describe, expect, it } from "vitest";
import { resolveSelectedVehicle } from "./selection";

const older = { id: "a-older", createdAt: "2025-01-01T10:00:00Z" };
const newer = { id: "b-newer", createdAt: "2026-06-01T10:00:00Z" };

describe("resolveSelectedVehicle", () => {
  it("returns the cookie vehicle when it is active", () => {
    expect(resolveSelectedVehicle([older, newer], "b-newer")).toBe(newer);
  });

  it("falls back to the oldest active vehicle when the cookie is stale", () => {
    expect(resolveSelectedVehicle([newer, older], "gone-or-archived")).toBe(older);
  });

  it("falls back to the oldest active vehicle when there is no cookie", () => {
    expect(resolveSelectedVehicle([newer, older], undefined)).toBe(older);
    expect(resolveSelectedVehicle([newer, older], null)).toBe(older);
    expect(resolveSelectedVehicle([newer, older], "")).toBe(older);
  });

  it("returns null when there are no active vehicles", () => {
    expect(resolveSelectedVehicle([], "b-newer")).toBeNull();
    expect(resolveSelectedVehicle([], undefined)).toBeNull();
  });

  it("breaks createdAt ties by id so the result is stable", () => {
    const x = { id: "x", createdAt: "2026-01-01T00:00:00Z" };
    const y = { id: "y", createdAt: "2026-01-01T00:00:00Z" };
    expect(resolveSelectedVehicle([y, x], null)).toBe(x);
    expect(resolveSelectedVehicle([x, y], null)).toBe(x);
  });

  it("does not mutate the input list", () => {
    const list = [newer, older];
    resolveSelectedVehicle(list, null);
    expect(list).toEqual([newer, older]);
  });
});
