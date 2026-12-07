import { describe, expect, it } from "vitest";
import {
  DTC_FORMAT_MESSAGE,
  addDtcCodes,
  normalizeDtc,
  parseDtcDrafts,
  parseFixChoice,
  validateIssue,
  validateIssueNote,
  validateResolution,
  NOTES_MAX,
} from "./validation";
import {
  ISSUE_STATUSES,
  appendNote,
  countOpenIssues,
  diffDtcs,
  filterIssues,
  fixChoiceValue,
  isIssueStatus,
  issueDtcSummary,
  issueReturnHref,
  issueStatusLabel,
  parseIssueFilter,
  partLinkLabel,
  safeIssueId,
} from "./issues";
import type { Issue, IssueDtc } from "./types";

const TODAY = "2026-12-07";
const UUID = "0b0c1d2e-3f40-4152-8364-758697a8b9ca";

describe("normalizeDtc", () => {
  it("uppercases and trims a valid code", () => {
    expect(normalizeDtc("p0301")).toEqual({ ok: true, code: "P0301" });
    expect(normalizeDtc("  b1a2f ")).toEqual({ ok: true, code: "B1A2F" });
    expect(normalizeDtc("U0100")).toEqual({ ok: true, code: "U0100" });
    expect(normalizeDtc("c0035")).toEqual({ ok: true, code: "C0035" });
  });

  it("rejects wrong length, wrong prefix and non-hex digits with the spec message", () => {
    for (const bad of ["", "P030", "P03011", "X0301", "P0G01", "PO301", "P 0301", "P0301.", "0301", "PP301"]) {
      expect(normalizeDtc(bad)).toEqual({ ok: false, error: DTC_FORMAT_MESSAGE });
    }
    expect(DTC_FORMAT_MESSAGE).toBe(
      "Use one letter (P, B, C, U) and four hex digits, e.g. P0301."
    );
  });

  it("rejects non-ASCII look-alikes", () => {
    expect(normalizeDtc("Ｐ0301").ok).toBe(false);
    expect(normalizeDtc("P０301").ok).toBe(false);
  });

  it("tolerates null/undefined", () => {
    expect(normalizeDtc(null).ok).toBe(false);
    expect(normalizeDtc(undefined).ok).toBe(false);
  });
});

describe("addDtcCodes", () => {
  const existing: IssueDtc[] = [{ code: "P0301", description: "Cylinder 1 misfire" }];

  it("adds a normalised code as a chip", () => {
    const result = addDtcCodes([], "p0301");
    expect(result.dtcs).toEqual([{ code: "P0301", description: null }]);
    expect(result.added).toEqual(["P0301"]);
    expect(result.error).toBeNull();
  });

  it("ignores a duplicate with a message and keeps the description", () => {
    const result = addDtcCodes(existing, "p0301");
    expect(result.dtcs).toEqual(existing);
    expect(result.added).toEqual([]);
    expect(result.error).toBe("P0301 already added.");
  });

  it("adds nothing and shows the format message for an invalid code", () => {
    const result = addDtcCodes(existing, "zzz");
    expect(result.dtcs).toEqual(existing);
    expect(result.error).toBe(DTC_FORMAT_MESSAGE);
  });

  it("commits several codes separated by comma, space or newline", () => {
    const result = addDtcCodes([], "p0301, p0420  b0100\nc0200");
    expect(result.added).toEqual(["P0301", "P0420", "B0100", "C0200"]);
    expect(result.error).toBeNull();
  });

  it("adds the valid ones and reports the first invalid one", () => {
    const result = addDtcCodes([], "p0301 nope p0420");
    expect(result.added).toEqual(["P0301", "P0420"]);
    expect(result.error).toBe(DTC_FORMAT_MESSAGE);
  });

  it("does not add the same code twice in one entry", () => {
    const result = addDtcCodes([], "p0301 P0301");
    expect(result.dtcs).toHaveLength(1);
    expect(result.error).toBe("P0301 already added.");
  });

  it("is a no-op for blank input", () => {
    expect(addDtcCodes(existing, "   ")).toEqual({ dtcs: existing, added: [], error: null });
  });

  it("never mutates its input", () => {
    const before = JSON.stringify(existing);
    addDtcCodes(existing, "p0420");
    expect(JSON.stringify(existing)).toBe(before);
  });
});

describe("parseDtcDrafts", () => {
  it("treats blank/missing as no codes", () => {
    expect(parseDtcDrafts("")).toEqual({ ok: true, value: [] });
    expect(parseDtcDrafts("   ")).toEqual({ ok: true, value: [] });
  });

  it("normalises, trims descriptions and dedupes by code (first wins)", () => {
    const json = JSON.stringify([
      { code: "p0301", description: "  Cylinder 1 misfire " },
      { code: "P0301", description: "dup" },
      { code: "p0420", description: "" },
    ]);
    expect(parseDtcDrafts(json)).toEqual({
      ok: true,
      value: [
        { code: "P0301", description: "Cylinder 1 misfire" },
        { code: "P0420", description: null },
      ],
    });
  });

  it("rejects invalid JSON, non-arrays, bad codes, long descriptions and too many codes", () => {
    expect(parseDtcDrafts("{").ok).toBe(false);
    expect(parseDtcDrafts('{"code":"P0301"}').ok).toBe(false);
    expect(parseDtcDrafts(JSON.stringify([{ code: "nope" }]))).toEqual({
      ok: false,
      error: DTC_FORMAT_MESSAGE,
    });
    expect(parseDtcDrafts(JSON.stringify([{ code: "P0301", description: "x".repeat(201) }])).ok).toBe(false);
    const many = Array.from({ length: 31 }, (_, i) => ({ code: `P${String(i).padStart(4, "0")}` }));
    expect(parseDtcDrafts(JSON.stringify(many)).ok).toBe(false);
  });

  it("rejects non-object entries", () => {
    expect(parseDtcDrafts(JSON.stringify(["P0301"])).ok).toBe(false);
    expect(parseDtcDrafts(JSON.stringify([null])).ok).toBe(false);
  });
});

describe("diffDtcs", () => {
  it("lists codes to delete and rows to upsert", () => {
    const current: IssueDtc[] = [
      { code: "P0301", description: null },
      { code: "P0420", description: "cat" },
    ];
    const desired: IssueDtc[] = [
      { code: "P0420", description: "catalyst" },
      { code: "B0100", description: null },
    ];
    expect(diffDtcs(current, desired)).toEqual({
      remove: ["P0301"],
      upsert: [
        { code: "P0420", description: "catalyst" },
        { code: "B0100", description: null },
      ],
    });
  });

  it("skips rows that did not change", () => {
    const same: IssueDtc[] = [{ code: "P0301", description: "x" }];
    expect(diffDtcs(same, same)).toEqual({ remove: [], upsert: [] });
  });
});

describe("validateIssue", () => {
  const base = {
    title: "Rattle at low speed",
    symptoms: "Only under 30 km/h",
    noticedOn: "2026-12-01",
    odometer: "61,200",
    status: "open",
    notes: "",
  };

  it("accepts a full issue", () => {
    expect(validateIssue(base, { today: TODAY })).toEqual({
      ok: true,
      value: {
        title: "Rattle at low speed",
        symptoms: "Only under 30 km/h",
        noticedOn: "2026-12-01",
        odometerKm: 61200,
        status: "open",
        troubleshootingNotes: null,
      },
    });
  });

  it("needs only a title and a date; odometer is optional", () => {
    const result = validateIssue(
      { title: "x", symptoms: "", noticedOn: TODAY, odometer: "", status: "", notes: "" },
      { today: TODAY }
    );
    expect(result).toEqual({
      ok: true,
      value: {
        title: "x",
        symptoms: null,
        noticedOn: TODAY,
        odometerKm: null,
        status: "open",
        troubleshootingNotes: null,
      },
    });
  });

  it("reports field errors keyed by form field name", () => {
    const result = validateIssue(
      {
        title: "  ",
        symptoms: "s".repeat(2001),
        noticedOn: "2026-12-08",
        odometer: "12.5",
        status: "resolved",
        notes: "n".repeat(NOTES_MAX + 1),
      },
      { today: TODAY }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(
        ["notes", "noticed_on", "odometer", "status", "symptoms", "title"].sort()
      );
      expect(result.errors.noticed_on).toBe("Date can't be in the future.");
    }
  });

  it("rejects a title over 200 characters and an impossible date", () => {
    const result = validateIssue(
      { ...base, title: "t".repeat(201), noticedOn: "2026-02-30" },
      { today: TODAY }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.title).toBeDefined();
      expect(result.errors.noticed_on).toBe("Enter a valid date.");
    }
  });

  it("allows diagnosing and rejects unknown statuses", () => {
    expect(validateIssue({ ...base, status: "diagnosing" }, { today: TODAY }).ok).toBe(true);
    expect(validateIssue({ ...base, status: "closed" }, { today: TODAY }).ok).toBe(false);
  });
});

describe("validateResolution", () => {
  const ctx = { today: TODAY, noticedOn: "2026-12-01" };

  it("requires resolution text and a date", () => {
    const result = validateResolution({ resolution: "  ", resolvedOn: "", fix: "" }, ctx);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.resolution).toBe("Describe how it was resolved.");
      expect(result.errors.resolved_on).toBe("Enter the date it was resolved.");
    }
  });

  it("accepts text, a date and no link", () => {
    expect(validateResolution({ resolution: "Tightened heat shield", resolvedOn: "2026-12-05", fix: "" }, ctx)).toEqual({
      ok: true,
      value: { resolution: "Tightened heat shield", resolvedOn: "2026-12-05", fix: null },
    });
  });

  it("accepts the same day as noticed, rejects earlier and future dates", () => {
    expect(validateResolution({ resolution: "x", resolvedOn: "2026-12-01", fix: "" }, ctx).ok).toBe(true);
    const before = validateResolution({ resolution: "x", resolvedOn: "2026-11-30", fix: "" }, ctx);
    expect(before.ok).toBe(false);
    if (!before.ok) expect(before.errors.resolved_on).toContain("before the date noticed");
    const future = validateResolution({ resolution: "x", resolvedOn: "2026-12-08", fix: "" }, ctx);
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.errors.resolved_on).toBe("Date can't be in the future.");
  });

  it("rejects over-long resolution text", () => {
    expect(
      validateResolution({ resolution: "r".repeat(NOTES_MAX + 1), resolvedOn: TODAY, fix: "" }, ctx).ok
    ).toBe(false);
  });

  it("carries a linked fix (maintenance or part, never both)", () => {
    const result = validateResolution(
      { resolution: "x", resolvedOn: TODAY, fix: `maintenance:${UUID}` },
      ctx
    );
    expect(result).toEqual({
      ok: true,
      value: { resolution: "x", resolvedOn: TODAY, fix: { kind: "maintenance", id: UUID } },
    });
    expect(validateResolution({ resolution: "x", resolvedOn: TODAY, fix: "bogus" }, ctx).ok).toBe(false);
  });
});

describe("parseFixChoice", () => {
  it("blank / none = no link", () => {
    expect(parseFixChoice("")).toEqual({ ok: true, fix: null });
    expect(parseFixChoice("none")).toEqual({ ok: true, fix: null });
  });

  it("parses kind:uuid for maintenance and part", () => {
    expect(parseFixChoice(`part:${UUID}`)).toEqual({ ok: true, fix: { kind: "part", id: UUID } });
    expect(fixChoiceValue("part", UUID)).toBe(`part:${UUID}`);
  });

  it("rejects both-at-once, unknown kinds and malformed ids", () => {
    expect(parseFixChoice(`maintenance:${UUID},part:${UUID}`).ok).toBe(false);
    expect(parseFixChoice(`vehicle:${UUID}`).ok).toBe(false);
    expect(parseFixChoice("part:123").ok).toBe(false);
    expect(parseFixChoice("part:").ok).toBe(false);
  });
});

describe("appendNote / validateIssueNote", () => {
  it("starts the notes with a dated line", () => {
    expect(appendNote(null, "Heat shield looks loose", "2026-12-05")).toBe(
      "2026-12-05: Heat shield looks loose"
    );
    expect(appendNote("", "x", "2026-12-05")).toBe("2026-12-05: x");
    expect(appendNote("   \n", "x", "2026-12-05")).toBe("2026-12-05: x");
  });

  it("appends below existing notes, keeping them ordered", () => {
    const first = appendNote(null, "a", "2026-12-01");
    const second = appendNote(first, "b", "2026-12-03");
    expect(second).toBe("2026-12-01: a\n2026-12-03: b");
  });

  it("trims the note and does not double the line break", () => {
    expect(appendNote("2026-12-01: a\n", "  b  ", "2026-12-03")).toBe("2026-12-01: a\n2026-12-03: b");
  });

  it("validates: a blank note is an error", () => {
    expect(validateIssueNote("  ", null, TODAY)).toEqual({
      ok: false,
      error: "Write a note first.",
    });
  });

  it("validates: the combined notes must fit", () => {
    const existing = "x".repeat(NOTES_MAX - 5);
    const result = validateIssueNote("hello", existing, TODAY);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("full");
  });

  it("validates: returns the new notes text", () => {
    expect(validateIssueNote("hi", "2026-12-01: a", TODAY)).toEqual({
      ok: true,
      notes: "2026-12-01: a\n2026-12-07: hi",
    });
  });
});

function issue(over: Partial<Issue> & Pick<Issue, "id" | "status">): Issue {
  return {
    vehicleId: "v1",
    title: "t",
    symptoms: null,
    noticedOn: "2026-12-01",
    odometerKm: null,
    troubleshootingNotes: null,
    resolution: null,
    resolvedOn: null,
    resolvedByMaintenanceId: null,
    resolvedByPartId: null,
    createdAt: "2026-12-01T00:00:00Z",
    dtcs: [],
    ...over,
  };
}

describe("status helpers and filters", () => {
  const list = [
    issue({ id: "a", status: "open" }),
    issue({ id: "b", status: "diagnosing" }),
    issue({ id: "c", status: "resolved", resolution: "x", resolvedOn: "2026-12-02" }),
  ];

  it("knows the three statuses and their labels", () => {
    expect(ISSUE_STATUSES).toEqual(["open", "diagnosing", "resolved"]);
    expect(isIssueStatus("open")).toBe(true);
    expect(isIssueStatus("closed")).toBe(false);
    expect(issueStatusLabel("diagnosing")).toBe("Diagnosing");
  });

  it("defaults the filter to Active and ignores unknown values", () => {
    expect(parseIssueFilter(undefined)).toBe("active");
    expect(parseIssueFilter("nope")).toBe("active");
    expect(parseIssueFilter("resolved")).toBe("resolved");
    expect(parseIssueFilter("all")).toBe("all");
  });

  it("filters: active = open + diagnosing; resolved stays reachable", () => {
    expect(filterIssues(list, "active").map((i) => i.id)).toEqual(["a", "b"]);
    expect(filterIssues(list, "open").map((i) => i.id)).toEqual(["a"]);
    expect(filterIssues(list, "diagnosing").map((i) => i.id)).toEqual(["b"]);
    expect(filterIssues(list, "resolved").map((i) => i.id)).toEqual(["c"]);
    expect(filterIssues(list, "all")).toHaveLength(3);
  });

  it("counts unresolved issues for the dashboard", () => {
    expect(countOpenIssues(list)).toBe(2);
    expect(countOpenIssues([])).toBe(0);
  });
});

describe("issueDtcSummary", () => {
  const dtcs = (n: number): IssueDtc[] =>
    Array.from({ length: n }, (_, i) => ({ code: `P030${i}`, description: null }));

  it("shows up to 3 codes and counts the rest", () => {
    expect(issueDtcSummary(dtcs(2))).toEqual({ shown: ["P0300", "P0301"], more: 0 });
    expect(issueDtcSummary(dtcs(5))).toEqual({ shown: ["P0300", "P0301", "P0302"], more: 2 });
    expect(issueDtcSummary([])).toEqual({ shown: [], more: 0 });
  });
});

describe("issue links", () => {
  it("labels a part for the picker", () => {
    expect(
      partLinkLabel({ brand: "Bosch", model: "QuietCast", installedOn: "2026-12-04" })
    ).toBe("Dec 4, 2026 · Bosch QuietCast");
    expect(partLinkLabel({ brand: "Bosch", model: null, installedOn: "2026-12-04" })).toBe(
      "Dec 4, 2026 · Bosch"
    );
  });

  it("validates issue ids used in return links", () => {
    expect(safeIssueId(UUID)).toBe(UUID);
    expect(safeIssueId("../../evil")).toBeNull();
    expect(safeIssueId(undefined)).toBeNull();
    expect(issueReturnHref(UUID)).toBe(`/vehicle/issues/${UUID}/resolve`);
  });
});
