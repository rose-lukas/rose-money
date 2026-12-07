import { describe, expect, it } from "vitest";
import { evaluateOdometer } from "./odometer";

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
