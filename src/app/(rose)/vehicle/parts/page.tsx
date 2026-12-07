import Link from "next/link";
import { Cog, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { PartsCategoryFilter } from "@/components/vehicle/parts-category-filter";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { cn } from "@/lib/utils";
import { getActiveVehicles, getSelectedVehicle, listParts } from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import {
  filterParts,
  parsePartsFilter,
  partCategoryLabel,
  partLabel,
  partLifetimeKm,
  type PartStatusFilter,
} from "@/lib/vehicle/parts";

type SearchParams = Promise<{ status?: string; category?: string; notice?: string }>;

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  "part-added": "Part added.",
  "part-saved": "Part saved.",
};

const STATUS_FILTERS: { value: PartStatusFilter; label: string }[] = [
  { value: "installed", label: "Installed" },
  { value: "replaced", label: "Replaced" },
  { value: "all", label: "All" },
];

function listHref(status: PartStatusFilter, category: string | null): string {
  const params = new URLSearchParams();
  if (status !== "installed") params.set("status", status);
  if (category) params.set("category", category);
  const query = params.toString();
  return query ? `/vehicle/parts?${query}` : "/vehicle/parts";
}

export default async function PartsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  const allParts = await listParts(vehicle.id);
  const filter = parsePartsFilter(params.status, params.category);
  const parts = filterParts(allParts, filter);
  const notice = params.notice ? NOTICES[params.notice] : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Parts</h1>
          <Link
            href="/vehicle/parts/new"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
          >
            <Plus aria-hidden="true" />
            Add part
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      {notice && <SavedNotice>{notice}</SavedNotice>}

      {allParts.length > 0 && (
        <div className="space-y-3">
          <nav aria-label="Filter by status">
            <ul className="flex flex-wrap gap-2">
              {STATUS_FILTERS.map((option) => {
                const active = filter.status === option.value;
                return (
                  <li key={option.value}>
                    <Link
                      href={listHref(option.value, filter.category)}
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
          <PartsCategoryFilter status={filter.status} category={filter.category ?? ""} />
        </div>
      )}

      {allParts.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <Cog className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">No parts recorded.</p>
          <Link href="/vehicle/parts/new" className={cn(buttonVariants({ size: "touch" }), "mt-4")}>
            Add part
          </Link>
        </div>
      ) : parts.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No {filter.status === "all" ? "" : `${filter.status} `}parts
            {filter.category ? ` in ${partCategoryLabel(filter.category).toLowerCase()}` : ""}.
          </p>
          <Link
            href="/vehicle/parts?status=all"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "mt-4")}
          >
            Show all parts
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {parts.map((part) => {
            const lifetime = partLifetimeKm(part);
            return (
              <li key={part.id}>
                <Link
                  href={`/vehicle/parts/${part.id}`}
                  className="block min-h-14 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                >
                  <p className="font-medium break-words">{partLabel(part)}</p>
                  {part.partNumber && (
                    <p className="font-mono text-xs break-all text-muted-foreground">
                      {part.partNumber}
                    </p>
                  )}
                  <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                    Installed {formatCalendarDate(part.installedOn)}
                    {part.installedOdometerKm !== null
                      ? ` · ${formatKm(part.installedOdometerKm)}`
                      : ""}
                  </p>
                  {part.status === "replaced" && (
                    <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                      Replaced
                      {part.replacedOn ? ` ${formatCalendarDate(part.replacedOn)}` : ""}
                      {lifetime !== null ? ` · lasted ${formatKm(lifetime)}` : ""}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {partCategoryLabel(part.category)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
