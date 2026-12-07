import Link from "next/link";
import { CarFront, Package } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { tireSetLabel, type TireSetSummary } from "@/lib/vehicle/tires";
import { RotationStatus } from "./rotation-status";
import { SeasonBadge } from "./season-badge";
import { TireMountSheet } from "./tire-mount-sheet";
import { TreadReadingSheet } from "./tread-reading-sheet";

interface TireSetCardProps {
  summary: TireSetSummary;
  /** The set currently on the car (shown in the swap summary of a stored set's install sheet). */
  outgoing: { label: string; accumulatedKm: number } | null;
  /** km since the last rotation (vehicle-wide baseline); shown on the active card. */
  kmSinceRotation: number | null;
  currentKm: number;
  today: string;
}

/**
 * A tire set on the Tires screen: season, size, On vehicle / In storage and
 * Accumulated km. The on-vehicle card also carries remove / rotation / tread
 * actions; a stored card carries "Install on vehicle" (swap when another set is on).
 */
export function TireSetCard({
  summary,
  outgoing,
  kmSinceRotation,
  currentKm,
  today,
}: TireSetCardProps) {
  const { set, status, accumulatedKm, installation } = summary;
  const label = tireSetLabel(set);
  const onVehicle = status === "on_vehicle";

  return (
    <article
      aria-labelledby={`set-${set.id}`}
      className={cn("rounded-xl border bg-card p-4", onVehicle && "border-primary/40")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`set-${set.id}`} className="text-base font-semibold break-words">
            <Link
              href={`/vehicle/tires/${set.id}`}
              className="underline-offset-4 hover:underline focus-visible:underline"
            >
              {label}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground break-words">{set.size}</p>
        </div>
        <SeasonBadge season={set.season} />
      </div>

      <p className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium">
        {onVehicle ? (
          <CarFront className="size-4" aria-hidden="true" />
        ) : (
          <Package className="size-4" aria-hidden="true" />
        )}
        {onVehicle ? "On vehicle" : "In storage"}
      </p>
      {onVehicle && installation && (
        <p className="text-sm text-muted-foreground tabular-nums">
          Installed {formatCalendarDate(installation.installedOn)} at{" "}
          {formatKm(installation.installedOdometerKm)}
        </p>
      )}

      <dl className="mt-3 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">Accumulated</dt>
          <dd className="font-medium tabular-nums">{formatKm(accumulatedKm)}</dd>
        </div>
      </dl>

      {onVehicle && (
        <div className="mt-2">
          <RotationStatus km={kmSinceRotation} />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {onVehicle ? (
          <>
            <TireMountSheet
              mode="remove"
              tireSetId={set.id}
              tireSetLabel={label}
              currentKm={currentKm}
              today={today}
              triggerLabel="Remove"
            />
            <Link
              href="/vehicle/tires/rotation/new"
              className={buttonVariants({ variant: "outline", size: "touch" })}
            >
              Record rotation
            </Link>
            <TreadReadingSheet tireSetId={set.id} tireSetLabel={label} today={today} />
          </>
        ) : (
          <TireMountSheet
            mode="install"
            tireSetId={set.id}
            tireSetLabel={label}
            outgoing={outgoing}
            currentKm={currentKm}
            today={today}
            triggerLabel="Install on vehicle"
            triggerVariant="default"
          />
        )}
      </div>
    </article>
  );
}
