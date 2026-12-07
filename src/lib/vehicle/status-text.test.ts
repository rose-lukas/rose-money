import { describe, expect, it } from "vitest";
import {
  bannerCopy,
  describeStatus,
  lastDoneLine,
  statusLabel,
} from "./status-text";
import type { ServiceStatusResult } from "./service-status";

const km = (n: string) => `${n}\u202fkm`;

function result(overrides: Partial<ServiceStatusResult>): ServiceStatusResult {
  return {
    status: "ok",
    dueKm: null,
    dueOn: null,
    remainingKm: null,
    remainingDays: null,
    bindingBy: null,
    ...overrides,
  };
}

describe("statusLabel", () => {
  it("names the four states in plain words", () => {
    expect(statusLabel("ok")).toBe("OK");
    expect(statusLabel("due_soon")).toBe("Due soon");
    expect(statusLabel("overdue")).toBe("Overdue");
    expect(statusLabel("no_record")).toBe("No record");
  });
});

describe("bannerCopy", () => {
  it("covers every banner state (UX §3)", () => {
    expect(bannerCopy({ overall: "ok", overdue: 0, dueSoon: 0 })).toBe("All good");
    expect(bannerCopy({ overall: "due_soon", overdue: 0, dueSoon: 1 })).toBe("1 due soon");
    expect(bannerCopy({ overall: "due_soon", overdue: 0, dueSoon: 3 })).toBe("3 due soon");
    expect(bannerCopy({ overall: "overdue", overdue: 2, dueSoon: 1 })).toBe("2 overdue · 1 due soon");
    expect(bannerCopy({ overall: "overdue", overdue: 1, dueSoon: 0 })).toBe("1 overdue");
    expect(bannerCopy({ overall: "no_record", overdue: 0, dueSoon: 0 })).toBe("No service history yet");
  });
});

describe("describeStatus: km binding", () => {
  it("reads 'Due in 650 km' with the date as the secondary dimension", () => {
    expect(
      describeStatus(
        result({
          status: "due_soon",
          bindingBy: "km",
          dueKm: 61350,
          remainingKm: 650,
          dueOn: "2027-01-12",
          remainingDays: 90,
        })
      )
    ).toEqual({ primary: `Due in ${km("650")}`, secondary: "or Jan 12, 2027" });
  });

  it("is km-only when there is no date", () => {
    expect(describeStatus(result({ bindingBy: "km", dueKm: 69350, remainingKm: 8000 }))).toEqual({
      primary: `Due in ${km("8,000")}`,
      secondary: null,
    });
  });

  it("says 'Due now' at exactly 0 km", () => {
    expect(describeStatus(result({ status: "due_soon", bindingBy: "km", dueKm: 60100, remainingKm: 0 })).primary).toBe(
      "Due now"
    );
  });

  it("reads 'Overdue by 1,200 km'", () => {
    expect(
      describeStatus(result({ status: "overdue", bindingBy: "km", dueKm: 60000, remainingKm: -1200 })).primary
    ).toBe(`Overdue by ${km("1,200")}`);
  });
});

describe("describeStatus: months binding", () => {
  const base = { bindingBy: "months" as const, dueOn: "2026-12-03" };

  it("counts days with correct singular/plural", () => {
    expect(describeStatus(result({ ...base, remainingDays: 12 })).primary).toBe("Due in 12 days");
    expect(describeStatus(result({ ...base, remainingDays: 1 })).primary).toBe("Due in 1 day");
  });

  it("says 'Due today' on the due date", () => {
    expect(describeStatus(result({ ...base, status: "due_soon", remainingDays: 0 })).primary).toBe("Due today");
  });

  it("reads 'Overdue by 12 days' / '1 day'", () => {
    expect(describeStatus(result({ ...base, status: "overdue", remainingDays: -12 })).primary).toBe(
      "Overdue by 12 days"
    );
    expect(describeStatus(result({ ...base, status: "overdue", remainingDays: -1 })).primary).toBe(
      "Overdue by 1 day"
    );
  });

  it("shows the km dimension as the secondary text", () => {
    expect(
      describeStatus(result({ ...base, remainingDays: 12, dueKm: 69350, remainingKm: 8000 }))
    ).toEqual({ primary: "Due in 12 days", secondary: `or at ${km("69,350")}` });
  });

  it("uses 'Due …' (not 'or …') for the other dimension when overdue", () => {
    expect(
      describeStatus(
        result({ status: "overdue", bindingBy: "km", dueKm: 60000, remainingKm: -50, dueOn: "2027-01-12", remainingDays: 90 })
      ).secondary
    ).toBe("Due Jan 12, 2027");
    expect(
      describeStatus(
        result({ status: "overdue", bindingBy: "months", dueOn: "2026-12-03", remainingDays: -4, dueKm: 70000, remainingKm: 900 })
      ).secondary
    ).toBe(`Due at ${km("70,000")}`);
  });
});

describe("describeStatus: no record", () => {
  it("never claims overdue", () => {
    expect(describeStatus(result({ status: "no_record" }))).toEqual({
      primary: "Not logged yet",
      secondary: null,
    });
  });
});

describe("lastDoneLine", () => {
  it("states date and odometer", () => {
    expect(lastDoneLine({ performedOn: "2026-06-03", odometerKm: 52100, createdAt: "x" })).toBe(
      `Last done Jun 3, 2026 at ${km("52,100")}`
    );
  });
});
