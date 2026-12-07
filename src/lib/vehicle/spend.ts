import type { ExpenseCategory, LedgerRow, LedgerSourceType, SpendTotalRow } from "./types";

/**
 * Expense categories, the ledger link rules and the spend breakdown (AD-9).
 * Money totals are aggregated in SQL (`vehicle_spend_totals`); nothing here
 * adds amounts together.
 */

/** Display order; also the DB CHECK on vehicle_expenses.category. */
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  "maintenance",
  "parts",
  "repair",
  "tools",
  "other",
];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  maintenance: "Maintenance",
  parts: "Parts",
  repair: "Repair",
  tools: "Tools",
  other: "Other",
};

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === "string" && (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

/** Label for a category key, or the raw key for an unknown one. */
export function expenseCategoryLabel(key: string): string {
  return isExpenseCategory(key) ? EXPENSE_CATEGORY_LABELS[key] : key;
}

/** Calendar year of a `YYYY-MM-DD` date (e.g. of the injected `today`). */
export function yearOf(isoDate: string): number {
  return Number(isoDate.slice(0, 4));
}

/** Earliest year the year switcher will accept. */
const MIN_SPEND_YEAR = 1900;

export type SpendPeriod = { kind: "year"; year: number } | { kind: "all" };

/**
 * `?year=` -> period. Missing, malformed, pre-1900 and future values fall back
 * to the current year; `all` selects all time.
 */
export function parseYearParam(raw: string | null | undefined, currentYear: number): SpendPeriod {
  if (raw === "all") return { kind: "all" };
  if (raw && /^\d{4}$/.test(raw)) {
    const year = Number(raw);
    if (year >= MIN_SPEND_YEAR && year <= currentYear) return { kind: "year", year };
  }
  return { kind: "year", year: currentYear };
}

export interface SpendBreakdownRow {
  category: string;
  label: string;
  totalCad: number;
  entryCount: number;
  /** Whole-number share of the grand total (display only). */
  percent: number;
}

export interface SpendBreakdown {
  /** The SQL grand total (identical on every row); 0 when there are no rows. */
  totalCad: number;
  rows: SpendBreakdownRow[];
}

/**
 * Orders and labels the RPC rows for display. The total is taken from the SQL
 * `grandTotalCad`, never recomputed here; percentages are ratios for display.
 */
export function spendBreakdown(rows: readonly SpendTotalRow[]): SpendBreakdown {
  const grand = rows[0]?.grandTotalCad ?? 0;
  const rank = (category: string): number => {
    const index = (EXPENSE_CATEGORIES as readonly string[]).indexOf(category);
    return index === -1 ? EXPENSE_CATEGORIES.length : index;
  };
  const ordered = [...rows].sort((a, b) => rank(a.category) - rank(b.category));
  return {
    totalCad: grand,
    rows: ordered.map((row) => ({
      category: row.category,
      label: expenseCategoryLabel(row.category),
      totalCad: row.totalCad,
      entryCount: row.entryCount,
      percent: grand > 0 ? Math.round((row.totalCad / grand) * 100) : 0,
    })),
  };
}

/**
 * Where a ledger row is edited (UX §6.5): maintenance and part rows open their
 * source record (prevents double entry); only standalone rows are edited in
 * Expenses.
 */
export function ledgerRowHref(row: Pick<LedgerRow, "sourceType" | "sourceId">): string {
  switch (row.sourceType) {
    case "maintenance":
      return `/vehicle/log/${row.sourceId}`;
    case "part":
      return `/vehicle/parts/${row.sourceId}`;
    case "standalone":
      return `/vehicle/expenses/${row.sourceId}/edit`;
  }
}

const SOURCE_LABELS: Record<LedgerSourceType, string> = {
  maintenance: "Maintenance entry",
  part: "Part",
  standalone: "Expense",
};

export function ledgerSourceLabel(sourceType: LedgerSourceType): string {
  return SOURCE_LABELS[sourceType];
}
