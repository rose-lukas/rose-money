import Link from "next/link";
import { CircleCheck, Plus, Wrench } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DtcMiniChips } from "@/components/vehicle/dtc-mini-chips";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { IssueStatusChip } from "@/components/vehicle/issue-status-chip";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { cn } from "@/lib/utils";
import { getActiveVehicles, getSelectedVehicle, listIssues } from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { ISSUE_FILTERS, filterIssues, parseIssueFilter } from "@/lib/vehicle/issues";

type SearchParams = Promise<{ status?: string; notice?: string }>;

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  deleted: "Issue deleted.",
};

export default async function IssuesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  const filter = parseIssueFilter(params.status);
  const all = await listIssues(vehicle.id);
  const issues = filterIssues(all, filter);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Issues</h1>
          <Link href="/vehicle/issues/new" className={cn(buttonVariants({ size: "touch" }), "shrink-0")}>
            <Plus aria-hidden="true" />
            Report issue
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      {params.notice && NOTICES[params.notice] && <SavedNotice>{NOTICES[params.notice]}</SavedNotice>}

      {all.length > 0 && (
        <nav aria-label="Filter by status">
          <ul className="flex flex-wrap gap-2">
            {ISSUE_FILTERS.map((option) => {
              const active = option.value === filter;
              return (
                <li key={option.value}>
                  <Link
                    href={
                      option.value === "active"
                        ? "/vehicle/issues"
                        : `/vehicle/issues?status=${option.value}`
                    }
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-background hover:bg-muted"
                    )}
                  >
                    {option.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {all.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <CircleCheck className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">No issues. Nice and quiet.</p>
          <Link href="/vehicle/issues/new" className={cn(buttonVariants({ size: "touch" }), "mt-4")}>
            Report issue
          </Link>
        </div>
      ) : issues.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">
            {filter === "active" ? "No active issues." : `No ${filter} issues.`}
          </p>
          <Link
            href="/vehicle/issues?status=all"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "mt-4")}
          >
            Show all issues
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {issues.map((issue) => {
            const linked = Boolean(issue.resolvedByMaintenanceId || issue.resolvedByPartId);
            return (
              <li key={issue.id}>
                <Link
                  href={`/vehicle/issues/${issue.id}`}
                  className="block min-h-14 space-y-2 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 font-medium break-words">{issue.title}</p>
                    <IssueStatusChip status={issue.status} className="shrink-0" />
                  </div>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {formatCalendarDate(issue.noticedOn)}
                    {issue.odometerKm !== null ? ` · ${formatKm(issue.odometerKm)}` : ""}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <DtcMiniChips dtcs={issue.dtcs} />
                    {linked && (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Wrench className="size-3.5" aria-hidden="true" />
                        Linked repair
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
