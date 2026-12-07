import { describe, expect, it } from "vitest";
import { evaluateEntryOdometer, evaluateOdometer } from "./odometer";

describe("evaluateOdometer", () => {
  it("is ok when the reading equals the current odometer", () => {
    expect(evaluateOdometer(61200, 61200)).toEqual({ kind: "ok" });
  });

  it("raises when the reading is higher", () => {
    expect(evaluateOdometer(61200, 61350)).toEqual({ kind: "raises" });
    expect(evaluateOdometer(0, 1)).toEqual({ kind: "raises" });
  });

  it("flags a regression when the reading is lower (typo guard)", () => {
    expect(evaluateOdometer(61200, 16350)).toEqual({ kind: "regression" });
    expect(evaluateOdometer(61200, 61199)).toEqual({ kind: "regression" });
    expect(evaluateOdometer(1, 0)).toEqual({ kind: "regression" });
  });
});

describe("evaluateEntryOdometer", () => {
  const today = "2026-12-07";

  it("is ok when equal, whatever the date", () => {
    expect(evaluateEntryOdometer(61200, 61200, today, today)).toEqual({ kind: "ok" });
    expect(evaluateEntryOdometer(61200, 61200, "2020-01-01", today)).toEqual({ kind: "ok" });
  });

  it("raises when higher, whatever the date", () => {
    expect(evaluateEntryOdometer(61200, 61300, today, today)).toEqual({ kind: "raises" });
    expect(evaluateEntryOdometer(61200, 61300, "2024-05-01", today)).toEqual({ kind: "raises" });
  });

  it("is a regression when lower and the date is today", () => {
    expect(evaluateEntryOdometer(61200, 16350, today, today)).toEqual({ kind: "regression" });
  });

  it("is a regression when lower and the date is in the future", () => {
    expect(evaluateEntryOdometer(61200, 61100, "2026-12-08", today)).toEqual({ kind: "regression" });
  });

  it("is backdated when lower and the date is before today (no prompt)", () => {
    expect(evaluateEntryOdometer(61200, 40000, "2026-12-06", today)).toEqual({ kind: "backdated" });
    expect(evaluateEntryOdometer(61200, 0, "2019-03-01", today)).toEqual({ kind: "backdated" });
  });
});
