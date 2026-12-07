import Link from "next/link";
import { History, Plus, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { HistoryControls } from "@/components/vehicle/history-controls";
import { HistoryTimeline } from "@/components/vehicle/history-timeline";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { cn } from "@/lib/utils";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getActiveVehicles, getSelectedVehicle, queryHistory } from "@/lib/vehicle/db/queries";
import {
  MAX_HISTORY_PAGE,
  activeFilterChips,
  historyHref,
  isFilterActive,
  parseHistoryParams,
  resultCountText,
} from "@/lib/vehicle/history";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function HistoryPage({ searchParams }: { searchParams: SearchParams }) {
  const [params, vehicles, vehicle] = await Promise.all([
    searchParams,
    getActiveVehicles(),
    getSelectedVehicle(),
  ]);
  if (!vehicle) return <EmptyVehicleState />;

  const { filter, page } = parseHistoryParams(params);
  const { events, total } = await queryHistory(vehicle.id, filter, page);
  const filtered = isFilterActive(filter);
  const chips = activeFilterChips(filter);
  const hasMore = events.length < total && page < MAX_HISTORY_PAGE;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <h1 className="text-xl font-semibold tracking-tight">History</h1>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      <HistoryControls vehicleId={vehicle.id} filter={filter} today={getTodayToronto()} />

      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Active filters">
          {chips.map((chip) => (
            <li key={chip.key}>
              <Link
                href={chip.removeHref}
                scroll={false}
                aria-label={`Remove filter: ${chip.label}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-muted px-3 text-sm transition-colors hover:bg-muted/70"
              >
                <span className="break-words">{chip.label}</span>
                <X className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(events.length > 0 || filtered) && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          {resultCountText(total)}
        </p>
      )}

      {events.length === 0 ? (
        filtered ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {filter.q ? `No history matches “${filter.q}”.` : "No history matches these filters."}
            </p>
            <Link
              href="/vehicle/history"
              className={cn(buttonVariants({ variant: "outline", size: "touch" }), "mt-4")}
            >
              Clear filters
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <History className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted-foreground">
              Your timeline fills up as you log work.
            </p>
            <Link
              href="/vehicle/log/new"
              className={cn(buttonVariants({ size: "touch" }), "mt-4")}
            >
              <Plus aria-hidden="true" />
              Log maintenance
            </Link>
          </div>
        )
      ) : (
        <>
          <HistoryTimeline events={events} query={filter.q} />
          {hasMore && (
            <div className="flex justify-center">
              <Link
                href={historyHref(filter, page + 1)}
                scroll={false}
                className={buttonVariants({ variant: "outline", size: "touch" })}
              >
                Load more
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
