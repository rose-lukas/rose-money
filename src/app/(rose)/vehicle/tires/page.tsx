import Link from "next/link";
import { CircleDot, Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { RotationList } from "@/components/vehicle/rotation-list";
import { RotationStatus } from "@/components/vehicle/rotation-status";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { SeasonBadge } from "@/components/vehicle/season-badge";
import { TireSetCard } from "@/components/vehicle/tire-set-card";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { cn } from "@/lib/utils";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getActiveVehicles, getSelectedVehicle, loadTireOverview } from "@/lib/vehicle/db/queries";
import { formatKm } from "@/lib/vehicle/format";
import { kmSinceLastRotation, summarizeTires, tireSetLabel } from "@/lib/vehicle/tires";

type SearchParams = Promise<{ notice?: string }>;

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  "set-added": "Tire set added.",
  "set-saved": "Tire set saved.",
  archived: "Tire set archived.",
  installed: "Tires installed.",
  swapped: "Tires swapped.",
  removed: "Tires removed.",
  "rotation-saved": "Rotation saved.",
};

export default async function TiresPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  const { sets, installations, rotations } = await loadTireOverview(vehicle.id);
  const today = getTodayToronto();
  const currentKm = vehicle.currentOdometerKm;

  const summaries = summarizeTires(sets, installations, currentKm);
  const liveSummaries = summaries.filter((s) => !s.set.archivedAt);
  const onVehicle = liveSummaries.find((s) => s.status === "on_vehicle") ?? null;
  const stored = liveSummaries.filter((s) => s.status === "in_storage");
  const archived = summaries.filter((s) => s.set.archivedAt);
  const kmSinceRotation = kmSinceLastRotation(rotations, currentKm);
  const notice = params.notice ? NOTICES[params.notice] : undefined;

  const outgoing = onVehicle
    ? { label: tireSetLabel(onVehicle.set), accumulatedKm: onVehicle.accumulatedKm }
    : null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight">Tires</h1>
          <Link
            href="/vehicle/tires/new"
            className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
          >
            <Plus aria-hidden="true" />
            Add tire set
          </Link>
        </div>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
      </header>

      {notice && <SavedNotice>{notice}</SavedNotice>}

      {sets.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <CircleDot className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">
            No tire sets yet. Add the set that&apos;s on your car, then your stored ones.
          </p>
          <Link href="/vehicle/tires/new" className={cn(buttonVariants({ size: "touch" }), "mt-4")}>
            Add tire set
          </Link>
        </div>
      ) : (
        <>
          <section aria-labelledby="on-vehicle-heading" className="space-y-2">
            <h2 id="on-vehicle-heading" className="text-sm font-medium text-muted-foreground">
              On the vehicle
            </h2>
            {onVehicle ? (
              <TireSetCard
                summary={onVehicle}
                outgoing={null}
                kmSinceRotation={kmSinceRotation}
                currentKm={currentKm}
                today={today}
              />
            ) : (
              <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                No tires installed. Install one of your sets below.
              </p>
            )}
          </section>

          {stored.length > 0 && (
            <section aria-labelledby="stored-heading" className="space-y-2">
              <h2 id="stored-heading" className="text-sm font-medium text-muted-foreground">
                Stored sets
              </h2>
              <ul className="space-y-3">
                {stored.map((summary) => (
                  <li key={summary.set.id}>
                    <TireSetCard
                      summary={summary}
                      outgoing={outgoing}
                      kmSinceRotation={null}
                      currentKm={currentKm}
                      today={today}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {archived.length > 0 && (
            <details className="rounded-xl border bg-card">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium">
                Archived sets ({archived.length})
              </summary>
              <ul className="divide-y border-t">
                {archived.map(({ set, accumulatedKm }) => (
                  <li key={set.id}>
                    <Link
                      href={`/vehicle/tires/${set.id}`}
                      className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 hover:bg-muted/50"
                    >
                      <span className="min-w-0">
                        <span className="block font-medium break-words">{tireSetLabel(set)}</span>
                        <span className="block text-sm text-muted-foreground break-words">
                          {set.size}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1 text-sm">
                        <SeasonBadge season={set.season} />
                        <span className="text-muted-foreground tabular-nums">
                          {formatKm(accumulatedKm)}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {(sets.length > 0 || rotations.length > 0) && (
        <section aria-labelledby="rotations-heading" className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 id="rotations-heading" className="text-sm font-medium text-muted-foreground">
              Rotations
            </h2>
            <Link
              href="/vehicle/tires/rotation/new"
              className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
            >
              Record rotation
            </Link>
          </div>
          <RotationStatus km={kmSinceRotation} />
          <RotationList rotations={rotations} sets={sets} />
        </section>
      )}
    </div>
  );
}
