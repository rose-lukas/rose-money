import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import type { SpendBreakdown } from "@/lib/vehicle/spend";

interface SpendCardProps {
  year: number;
  /** From `spendBreakdown(getSpendTotals(vehicleId, year))`; null when the figures couldn't be loaded. */
  breakdown: SpendBreakdown | null;
}

/**
 * Dashboard spend card (FR-4, UX §4 item 7): "2026 spend $1,248.60" and a text
 * split by category. Figures are the same `vehicle_spend_totals` result the
 * Expenses page shows for the current year, so the two can't disagree. The
 * whole card links to Expenses.
 */
export function SpendCard({ year, breakdown }: SpendCardProps) {
  return (
    <section aria-labelledby="spend-heading" className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="spend-heading" className="text-sm font-medium text-muted-foreground">
          {year} spend
        </h2>
        <Link
          href="/vehicle/expenses"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          See expenses
        </Link>
      </div>

      {breakdown ? (
        <Link
          href="/vehicle/expenses"
          className="-mx-2 mt-1 block space-y-2 rounded-lg p-2 hover:bg-muted/50"
        >
          <span className="block text-2xl font-semibold tabular-nums">
            {formatCurrency(breakdown.totalCad)}
          </span>
          {breakdown.rows.length > 0 ? (
            <span className="block space-y-0.5 text-sm text-muted-foreground">
              {breakdown.rows.map((row) => (
                <span key={row.category} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{row.label}</span>
                  <span className="shrink-0 tabular-nums">{formatCurrency(row.totalCad)}</span>
                </span>
              ))}
            </span>
          ) : (
            <span className="block text-sm text-muted-foreground">No expenses for {year}.</span>
          )}
        </Link>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Spending isn&apos;t available right now. Try again in a moment.
        </p>
      )}
    </section>
  );
}
