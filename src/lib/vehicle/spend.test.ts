import { describe, expect, it } from "vitest";
import {
  EXPENSE_CATEGORIES,
  expenseCategoryLabel,
  isExpenseCategory,
  ledgerRowHref,
  ledgerSourceLabel,
  parseYearParam,
  spendBreakdown,
  yearOf,
} from "./spend";
import type { LedgerRow, SpendTotalRow } from "./types";

function total(category: string, totalCad: number, grandTotalCad: number, entryCount = 1): SpendTotalRow {
  return { category, totalCad, entryCount, grandTotalCad };
}

describe("expense categories", () => {
  it("keeps the AD-9 order and recognises only those keys", () => {
    expect(EXPENSE_CATEGORIES).toEqual(["maintenance", "parts", "repair", "tools", "other"]);
    expect(isExpenseCategory("tools")).toBe(true);
    expect(isExpenseCategory("fuel")).toBe(false);
    expect(isExpenseCategory(null)).toBe(false);
  });

  it("labels categories and falls back to the raw key", () => {
    expect(expenseCategoryLabel("parts")).toBe("Parts");
    expect(expenseCategoryLabel("weird")).toBe("weird");
  });
});

describe("yearOf", () => {
  it("is the year of a calendar date", () => {
    expect(yearOf("2026-12-07")).toBe(2026);
    expect(yearOf("1999-01-01")).toBe(1999);
  });
});

describe("parseYearParam", () => {
  it("defaults to the current year", () => {
    expect(parseYearParam(undefined, 2026)).toEqual({ kind: "year", year: 2026 });
    expect(parseYearParam("", 2026)).toEqual({ kind: "year", year: 2026 });
  });

  it("accepts a past or current year", () => {
    expect(parseYearParam("2024", 2026)).toEqual({ kind: "year", year: 2024 });
    expect(parseYearParam("2026", 2026)).toEqual({ kind: "year", year: 2026 });
  });

  it("accepts all time", () => {
    expect(parseYearParam("all", 2026)).toEqual({ kind: "all" });
  });

  it("falls back to the current year for future, malformed or absurd values", () => {
    for (const bad of ["2027", "26", "abc", "2024.5", "-2024", "1800", "0"]) {
      expect(parseYearParam(bad, 2026)).toEqual({ kind: "year", year: 2026 });
    }
  });
});

describe("spendBreakdown", () => {
  it("is empty with a zero total when there are no rows", () => {
    expect(spendBreakdown([])).toEqual({ totalCad: 0, rows: [] });
  });

  it("takes the total from SQL (grandTotalCad), not by adding the rows", () => {
    // Rows deliberately do not add up to the grand total: the breakdown must
    // not recompute it.
    const result = spendBreakdown([total("parts", 10, 999.99), total("tools", 20, 999.99)]);
    expect(result.totalCad).toBe(999.99);
  });

  it("orders by category order and attaches labels and whole-number percentages", () => {
    const result = spendBreakdown([
      total("tools", 25, 100, 2),
      total("maintenance", 50, 100, 3),
      total("repair", 25, 100, 1),
    ]);
    expect(result.rows.map((r) => r.category)).toEqual(["maintenance", "repair", "tools"]);
    expect(result.rows.map((r) => r.label)).toEqual(["Maintenance", "Repair", "Tools"]);
    expect(result.rows.map((r) => r.percent)).toEqual([50, 25, 25]);
    expect(result.rows[0]).toMatchObject({ totalCad: 50, entryCount: 3 });
  });

  it("puts an unknown category last and guards a zero grand total", () => {
    const result = spendBreakdown([total("fuel", 5, 0), total("parts", 0, 0)]);
    expect(result.rows.map((r) => r.category)).toEqual(["parts", "fuel"]);
    expect(result.rows.every((r) => r.percent === 0)).toBe(true);
  });
});

describe("ledger rows", () => {
  const base: LedgerRow = {
    sourceType: "maintenance",
    sourceId: "abc",
    category: "maintenance",
    amountCad: 78.4,
    spentOn: "2026-12-04",
    vendor: null,
    description: null,
  };

  it("links maintenance and part rows to their source and standalone rows to the expense editor", () => {
    expect(ledgerRowHref(base)).toBe("/vehicle/log/abc");
    expect(ledgerRowHref({ ...base, sourceType: "part", sourceId: "p1" })).toBe("/vehicle/parts/p1");
    expect(ledgerRowHref({ ...base, sourceType: "standalone", sourceId: "e1" })).toBe(
      "/vehicle/expenses/e1/edit"
    );
  });

  it("names the source", () => {
    expect(ledgerSourceLabel("maintenance")).toBe("Maintenance entry");
    expect(ledgerSourceLabel("part")).toBe("Part");
    expect(ledgerSourceLabel("standalone")).toBe("Expense");
  });
});
