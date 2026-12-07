import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_TYPE_LABELS,
  isMaintenanceType,
  serviceLabel,
} from "@/lib/vehicle/catalog";
import {
  getActiveVehicles,
  getMaintenanceById,
  getSelectedVehicle,
  listMaintenance,
} from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { describeSavedEntries, parseSavedIds } from "@/lib/vehicle/multi-service";

type SearchParams = Promise<{ type?: string; saved?: string; deleted?: string }>;

export default async function MaintenanceLogPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  const serviceType = isMaintenanceType(params.type) ? params.type : undefined;
  const [allEntries, savedEntries] = await Promise.all([
    listMaintenance(vehicle.id),
    Promise.all(parseSavedIds(params.saved).map((id) => getMaintenanceById(id))),
  ]);
  // Only entries of the selected vehicle are described, in the order saved.
  const savedMessage = describeSavedEntries(
    savedEntries.filter((e): e is NonNullable<typeof e> => e !== null && e.vehicleId === vehicle.id)
  );
  const hasAnyEntries = allEntries.length > 0;
  const entries = serviceType
    ? allEntries.filter((entry) => entry.serviceType === serviceType)
    : allEntries;

  const filters: { label: string; href: string; active: boolean }[] = [
    { label: "All", href: "/vehicle/log", active: !serviceType },
    ...MAINTENANCE_TYPES.map((type) => ({
      label: MAINTENANCE_TYPE_LABELS[type],
      href: `/vehicle/log?type=${type}`,
      active: serviceType === type,
    })),
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Maintenance log</h1>
          <Link
            href="/vehicle/log/new"
            className={cn(buttonVariants({ size: "touch" }), "hidden shrink-0 sm:inline-flex")}
          >
            <Plus aria-hidden="true" />
            Log maintenance
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      {savedMessage && <SavedNotice>{savedMessage}</SavedNotice>}
      {params.deleted === "1" && <SavedNotice>Entry deleted.</SavedNotice>}

      {hasAnyEntries && (
        <nav aria-label="Filter by service type">
          <ul className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <li key={filter.label}>
                <Link
                  href={filter.href}
                  aria-current={filter.active ? "true" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors",
                    filter.active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background hover:bg-muted"
                  )}
                >
                  {filter.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {!hasAnyEntries ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <ClipboardList className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">No maintenance logged yet.</p>
          <Link
            href="/vehicle/log/new"
            className={cn(buttonVariants({ size: "touch" }), "mt-4")}
          >
            Log your first service
          </Link>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No {serviceType ? MAINTENANCE_TYPE_LABELS[serviceType].toLowerCase() : ""} entries.
          </p>
          <Link
            href="/vehicle/log"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "mt-4")}
          >
            Show all entries
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => {
            const label = serviceLabel(entry.serviceKey);
            const typeLabel = MAINTENANCE_TYPE_LABELS[entry.serviceType];
            return (
              <li key={entry.id}>
                <Link
                  href={`/vehicle/log/${entry.id}`}
                  className="flex min-h-14 items-start justify-between gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {label}
                      {label !== typeLabel && (
                        <span className="font-normal text-muted-foreground"> · {typeLabel}</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                      {formatCalendarDate(entry.performedOn)} · {formatKm(entry.odometerKm)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground break-words">
                      {entry.isDiy ? "DIY" : (entry.vendor ?? "Shop")}
                    </p>
                  </div>
                  {entry.costCad ? (
                    <p className="shrink-0 text-sm font-medium tabular-nums">
                      {formatCurrency(entry.costCad)}
                    </p>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
