import Link from "next/link";
import { CarFront } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatKm } from "@/lib/vehicle/format";
import { tireSetLabel, type ActiveTireSet } from "@/lib/vehicle/tires";
import { RotationStatus } from "./rotation-status";
import { SeasonBadge } from "./season-badge";

interface TiresCardProps {
  /** From `loadTireOverview().active` (the pure `activeSet()`); null = nothing installed. */
  active: ActiveTireSet | null;
  /** From the pure `accumulatedKm()` via `summarizeTires()`; ignored when `active` is null. */
  accumulatedKm: number;
  /** From the pure `kmSinceLastRotation()`; null = no rotation recorded. */
  kmSinceRotation: number | null;
  hasSets: boolean;
}

/** Dashboard Tires card (FR-4, UX §4 item 5). The whole header links to the Tires screen. */
export function TiresCard({ active, accumulatedKm, kmSinceRotation, hasSets }: TiresCardProps) {
  return (
    <section aria-labelledby="tires-heading" className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="tires-heading" className="text-sm font-medium text-muted-foreground">
          Tires
        </h2>
        <Link
          href="/vehicle/tires"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {active ? "See tires" : hasSets ? "Install a set" : "Add a tire set"}
        </Link>
      </div>

      {active ? (
        <Link
          href={`/vehicle/tires/${active.set.id}`}
          className="-mx-2 mt-1 block space-y-2 rounded-lg p-2 hover:bg-muted/50"
        >
          <span className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-medium break-words">{tireSetLabel(active.set)}</span>
              <span className="block text-sm text-muted-foreground break-words">
                {active.set.size}
              </span>
            </span>
            <SeasonBadge season={active.set.season} />
          </span>
          <span className="block text-sm">
            <span className="text-muted-foreground">Accumulated: </span>
            <span className="font-medium tabular-nums">{formatKm(accumulatedKm)}</span>
          </span>
          <RotationStatus km={kmSinceRotation} />
        </Link>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <CarFront className="size-4" aria-hidden="true" />
            No tires installed
          </p>
          <RotationStatus km={kmSinceRotation} />
          <Link
            href="/vehicle/tires"
            className={buttonVariants({ variant: "outline", size: "touch" })}
          >
            {hasSets ? "Install a set" : "Add a tire set"}
          </Link>
        </div>
      )}
    </section>
  );
}
