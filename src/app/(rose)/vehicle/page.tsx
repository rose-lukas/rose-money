import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { LastDoneCard } from "@/components/vehicle/last-done-card";
import { OdometerCard } from "@/components/vehicle/odometer-card";
import { OpenIssuesCard } from "@/components/vehicle/open-issues-card";
import { SpendCard } from "@/components/vehicle/spend-card";
import { StatusBanner } from "@/components/vehicle/status-banner";
import { StatusList } from "@/components/vehicle/status-list";
import { TiresCard } from "@/components/vehicle/tires-card";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { loadIntervals } from "@/lib/vehicle/db/intervals";
import {
  getActiveVehicles,
  getSelectedVehicle,
  getSpendTotals,
  listIssues,
  listMaintenance,
  loadTireOverview,
} from "@/lib/vehicle/db/queries";
import { formatVehicleName, formatVinTail } from "@/lib/vehicle/format";
import { countOpenIssues } from "@/lib/vehicle/issues";
import {
  buildServiceStatusRows,
  lastPerServiceType,
  summarizeStatuses,
} from "@/lib/vehicle/service-status";
import { spendBreakdown, yearOf, type SpendBreakdown } from "@/lib/vehicle/spend";
import { kmSinceLastRotation, summarizeTires } from "@/lib/vehicle/tires";

/**
 * Year-to-date spend from the same `vehicle_spend_totals` RPC the Expenses page
 * uses (AD-9), so the card equals the Expenses current-year total. A failure
 * (e.g. migration 010 not applied yet) only degrades this card, never the
 * dashboard.
 */
async function loadYearSpend(vehicleId: string, year: number): Promise<SpendBreakdown | null> {
  try {
    return spendBreakdown(await getSpendTotals(vehicleId, year));
  } catch (error) {
    console.error("Dashboard spend failed:", error);
    return null;
  }
}

/**
 * Unresolved issues for the dashboard card (FR-4): the count plus up to two
 * titles. A failure (e.g. migration 011 not applied yet) only degrades this
 * card, never the dashboard.
 */
async function loadOpenIssues(
  vehicleId: string
): Promise<{ count: number; titles: string[] } | null> {
  try {
    const open = (await listIssues(vehicleId)).filter((issue) => issue.status !== "resolved");
    return { count: countOpenIssues(open), titles: open.slice(0, 2).map((issue) => issue.title) };
  } catch (error) {
    console.error("Dashboard issues failed:", error);
    return null;
  }
}

export default async function VehicleDashboardPage() {
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);

  if (!vehicle) return <EmptyVehicleState />;

  const today = getTodayToronto();
  const spendYear = yearOf(today);

  // loadIntervals seeds any missing default rows first (AD-5).
  const [maintenance, tires, intervals, spend, openIssues] = await Promise.all([
    listMaintenance(vehicle.id),
    loadTireOverview(vehicle.id),
    loadIntervals(vehicle.id),
    loadYearSpend(vehicle.id, spendYear),
    loadOpenIssues(vehicle.id),
  ]);
  const lastDone = lastPerServiceType(maintenance);
  const statusRows = buildServiceStatusRows({
    intervals,
    maintenance,
    rotations: tires.rotations,
    currentKm: vehicle.currentOdometerKm,
    today,
  });
  const statusSummary = summarizeStatuses(statusRows.map((row) => row.result.status));
  const activeAccumulatedKm = tires.active
    ? (summarizeTires([tires.active.set], tires.installations, vehicle.currentOdometerKm)[0]
        ?.accumulatedKm ?? 0)
    : 0;
  const kmSinceRotation = kmSinceLastRotation(tires.rotations, vehicle.currentOdometerKm);

  const vinTail = formatVinTail(vehicle.vin);
  const subline = [vehicle.plate, vinTail ? `VIN ending …${vinTail}` : null]
    .filter(Boolean)
    .join(" · ");

  const overview: { label: string; value: string; mono?: boolean }[] = [
    { label: "Make", value: vehicle.make },
    { label: "Model", value: vehicle.model },
    { label: "Year", value: String(vehicle.year) },
    ...(vehicle.plate ? [{ label: "Plate", value: vehicle.plate }] : []),
    ...(vehicle.vin ? [{ label: "VIN", value: vehicle.vin, mono: true }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-4 lg:max-w-3xl">
      <header className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight break-words">
              {formatVehicleName(vehicle)}
            </h1>
            {subline && <p className="mt-0.5 text-sm text-muted-foreground">{subline}</p>}
          </div>
          <Link
            href={`/vehicle/vehicles/${vehicle.id}/edit`}
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
          >
            Edit
            <span className="sr-only"> vehicle</span>
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      <OdometerCard vehicleId={vehicle.id} currentKm={vehicle.currentOdometerKm} />

      <section aria-labelledby="status-heading" className="space-y-2">
        <StatusBanner summary={statusSummary} hasIntervals={statusRows.length > 0} />
        {statusRows.length > 0 && <StatusList rows={statusRows} />}
      </section>

      <LastDoneCard rows={lastDone} />

      <TiresCard
        active={tires.active}
        accumulatedKm={activeAccumulatedKm}
        kmSinceRotation={kmSinceRotation}
        hasSets={tires.sets.some((set) => !set.archivedAt)}
      />

      <OpenIssuesCard count={openIssues?.count ?? null} titles={openIssues?.titles ?? []} />

      <SpendCard year={spendYear} breakdown={spend} />

      <section aria-labelledby="overview-heading" className="rounded-xl border bg-card p-4">
        <h2 id="overview-heading" className="text-sm font-medium text-muted-foreground">
          Vehicle
        </h2>
        <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {overview.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className={cn("text-right break-words", row.mono && "font-mono break-all")}>
                {row.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
