import { formatCurrency } from "@/lib/format";
import type { SpendBreakdown } from "@/lib/vehicle/spend";

/**
 * Per-category totals as a text list with a proportional bar (UX §6.5). All
 * figures come from `vehicle_spend_totals` via `spendBreakdown()`; nothing is
 * added up here. The bar is decorative (the amount and share are in the text).
 */
export function SpendBreakdownList({ breakdown }: { breakdown: SpendBreakdown }) {
  return (
    <ul className="space-y-3">
      {breakdown.rows.map((row) => (
        <li key={row.category}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">{row.label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="font-medium">{formatCurrency(row.totalCad)}</span>
              <span className="text-muted-foreground"> · {row.percent}%</span>
            </span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.max(row.percent, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
