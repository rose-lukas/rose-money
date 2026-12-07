import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Receipt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { SpendBreakdownList } from "@/components/vehicle/spend-breakdown-list";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getActiveVehicles,
  getEarliestSpendYear,
  getSelectedVehicle,
  getSpendTotals,
  listLedger,
  listMaintenance,
} from "@/lib/vehicle/db/queries";
import { formatCalendarDate } from "@/lib/vehicle/format";
import {
  expenseCategoryLabel,
  ledgerRowHref,
  ledgerSourceLabel,
  parseYearParam,
  spendBreakdown,
  yearOf,
} from "@/lib/vehicle/spend";
import type { LedgerRow } from "@/lib/vehicle/types";

type SearchParams = Promise<{ year?: string; notice?: string }>;

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  "expense-added": "Expense added.",
  "expense-saved": "Expense saved.",
  "expense-deleted": "Expense deleted.",
};

const chipLink =
  "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors";

export default async function ExpensesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  const currentYear = yearOf(getTodayToronto());
  const period = parseYearParam(params.year, currentYear);
  const year = period.kind === "year" ? period.year : null;

  const [ledger, totals, earliestYear, maintenance] = await Promise.all([
    listLedger(vehicle.id, year),
    getSpendTotals(vehicle.id, year),
    getEarliestSpendYear(vehicle.id),
    listMaintenance(vehicle.id),
  ]);
  const breakdown = spendBreakdown(totals);
  const notice = params.notice ? NOTICES[params.notice] : undefined;
  const serviceKeyById = new Map(maintenance.map((entry) => [entry.id, entry.serviceKey]));

  const periodLabel = period.kind === "all" ? "All time" : String(period.year);
  const prevYear = period.kind === "year" && period.year > (earliestYear ?? currentYear) ? period.year - 1 : null;
  const nextYear = period.kind === "year" && period.year < currentYear ? period.year + 1 : null;

  function primaryText(row: LedgerRow): string {
    if (row.sourceType === "maintenance") {
      const key = serviceKeyById.get(row.sourceId);
      return key ? serviceLabel(key) : ledgerSourceLabel("maintenance");
    }
    if (row.sourceType === "part") return row.description || ledgerSourceLabel("part");
    return row.vendor || row.description || expenseCategoryLabel(row.category);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Expenses</h1>
          <Link
            href="/vehicle/expenses/new"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
          >
            <Plus aria-hidden="true" />
            Add expense
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      {notice && <SavedNotice>{notice}</SavedNotice>}

      <nav aria-label="Period" className="flex flex-wrap items-center gap-2">
        {period.kind === "year" ? (
          <div className="flex items-center gap-1">
            {prevYear !== null ? (
              <Link
                href={`/vehicle/expenses?year=${prevYear}`}
                aria-label={`Previous year, ${prevYear}`}
                className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="inline-block size-11" aria-hidden="true" />
            )}
            <span className="min-w-14 text-center text-base font-semibold tabular-nums">
              {period.year}
            </span>
            {nextYear !== null ? (
              <Link
                href={`/vehicle/expenses?year=${nextYear}`}
                aria-label={`Next year, ${nextYear}`}
                className="inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="inline-block size-11" aria-hidden="true" />
            )}
          </div>
        ) : (
          <Link
            href={`/vehicle/expenses?year=${currentYear}`}
            className={cn(chipLink, "border-input bg-background hover:bg-muted")}
          >
            By year
          </Link>
        )}
        <Link
          href="/vehicle/expenses?year=all"
          aria-current={period.kind === "all" ? "true" : undefined}
          className={cn(
            chipLink,
            period.kind === "all"
              ? "border-primary bg-primary text-primary-foreground"
              : "border-input bg-background hover:bg-muted"
          )}
        >
          All time
        </Link>
      </nav>

      <section aria-labelledby="total-heading" className="rounded-xl border bg-card p-4">
        <h2 id="total-heading" className="text-sm font-medium text-muted-foreground">
          {periodLabel} total
        </h2>
        <p className="mt-1 text-3xl font-semibold tabular-nums">
          {formatCurrency(breakdown.totalCad)}
        </p>
        {breakdown.rows.length > 0 && (
          <div className="mt-4">
            <SpendBreakdownList breakdown={breakdown} />
          </div>
        )}
      </section>

      {ledger.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Receipt className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">
            {period.kind === "all" ? "No expenses yet." : `No expenses for ${period.year}.`}
          </p>
          <Link
            href="/vehicle/expenses/new"
            className={cn(buttonVariants({ size: "touch" }), "mt-4")}
          >
            Add expense
          </Link>
        </div>
      ) : (
        <section aria-labelledby="ledger-heading" className="space-y-2">
          <h2 id="ledger-heading" className="text-sm font-medium text-muted-foreground">
            {ledger.length === 1 ? "1 expense" : `${ledger.length} expenses`}
          </h2>
          <ul className="space-y-2">
            {ledger.map((row) => (
              <li key={`${row.sourceType}-${row.sourceId}`}>
                <Link
                  href={ledgerRowHref(row)}
                  className="block min-h-14 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 font-medium break-words">{primaryText(row)}</span>
                    <span className="shrink-0 font-medium tabular-nums">
                      {formatCurrency(row.amountCad)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground tabular-nums">
                    {formatCalendarDate(row.spentOn)}
                    {row.vendor && row.vendor !== primaryText(row) ? ` · ${row.vendor}` : ""}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-full border px-2 py-0.5 text-muted-foreground">
                      {expenseCategoryLabel(row.category)}
                    </span>
                    {row.sourceType !== "standalone" && (
                      <span className="rounded-full border border-dashed px-2 py-0.5 text-muted-foreground">
                        From {ledgerSourceLabel(row.sourceType).toLowerCase()}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
