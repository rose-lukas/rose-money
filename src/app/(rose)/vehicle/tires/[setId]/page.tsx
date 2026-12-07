import Link from "next/link";
import { notFound } from "next/navigation";
import { CarFront, ChevronLeft, Package } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { RotationList } from "@/components/vehicle/rotation-list";
import { SeasonBadge } from "@/components/vehicle/season-badge";
import { TreadList } from "@/components/vehicle/tread-list";
import { TreadReadingSheet } from "@/components/vehicle/tread-reading-sheet";
import { cn } from "@/lib/utils";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getTireSetById,
  getVehicleById,
  listInstallations,
  listRotations,
  listTreadReadings,
} from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { accumulatedKm, tireSetLabel, treadDeltas } from "@/lib/vehicle/tires";

export default async function TireSetDetailPage({
  params,
}: {
  params: Promise<{ setId: string }>;
}) {
  const { setId } = await params;
  const set = await getTireSetById(setId);
  if (!set) notFound();

  // The set's own vehicle (never the cookie) supplies the odometer for derived km.
  const vehicle = await getVehicleById(set.vehicleId);
  if (!vehicle) notFound();

  const [allInstallations, readings, allRotations] = await Promise.all([
    listInstallations(vehicle.id),
    listTreadReadings(set.id),
    listRotations(vehicle.id),
  ]);

  const currentKm = vehicle.currentOdometerKm;
  const installations = allInstallations.filter((i) => i.tireSetId === set.id);
  const onVehicle = installations.some((i) => i.removedOn === null);
  const rotations = allRotations.filter((r) => r.tireSetId === set.id);
  const label = tireSetLabel(set);
  const today = getTodayToronto();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-start gap-1">
        <Link
          href="/vehicle/tires"
          aria-label="Back to tires"
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1 space-y-1 pt-1.5">
          <h1 className="text-xl font-semibold tracking-tight break-words">{label}</h1>
          <p className="text-sm text-muted-foreground break-words">{set.size}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <SeasonBadge season={set.season} />
            <span className="inline-flex items-center gap-1.5 text-sm font-medium">
              {onVehicle ? (
                <CarFront className="size-4" aria-hidden="true" />
              ) : (
                <Package className="size-4" aria-hidden="true" />
              )}
              {set.archivedAt ? "Archived" : onVehicle ? "On vehicle" : "In storage"}
            </span>
          </div>
        </div>
        <Link
          href={`/vehicle/tires/${set.id}/edit`}
          className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
        >
          Edit
          <span className="sr-only"> tire set</span>
        </Link>
      </div>

      <section aria-labelledby="totals-heading" className="rounded-xl border bg-card p-4">
        <h2 id="totals-heading" className="text-sm font-medium text-muted-foreground">
          Accumulated
        </h2>
        <p className="mt-1 text-3xl font-semibold tabular-nums">
          {formatKm(accumulatedKm(installations, currentKm))}
        </p>
        {set.purchasedOn && (
          <p className="mt-1 text-sm text-muted-foreground">
            Purchased {formatCalendarDate(set.purchasedOn)}
          </p>
        )}
      </section>

      <section aria-labelledby="installs-heading" className="space-y-2">
        <h2 id="installs-heading" className="text-sm font-medium text-muted-foreground">
          Installations
        </h2>
        {installations.length === 0 ? (
          <p className="text-sm text-muted-foreground">Never installed.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {installations.map((installation) => (
              <li key={installation.id} className="space-y-0.5 p-3">
                <p className="text-sm tabular-nums">
                  {formatCalendarDate(installation.installedOn)} ·{" "}
                  {formatKm(installation.installedOdometerKm)}
                  <span className="text-muted-foreground"> → </span>
                  {installation.removedOn !== null && installation.removedOdometerKm !== null
                    ? `${formatCalendarDate(installation.removedOn)} · ${formatKm(installation.removedOdometerKm)}`
                    : "Now"}
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {formatKm(accumulatedKm([installation], currentKm))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="tread-heading" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="tread-heading" className="text-sm font-medium text-muted-foreground">
            Tread
          </h2>
          <TreadReadingSheet tireSetId={set.id} tireSetLabel={label} today={today} />
        </div>
        <TreadList deltas={treadDeltas(readings)} />
      </section>

      <section aria-labelledby="set-rotations-heading" className="space-y-2">
        <h2 id="set-rotations-heading" className="text-sm font-medium text-muted-foreground">
          Rotations
        </h2>
        <RotationList rotations={rotations} sets={[set]} />
      </section>
    </div>
  );
}
