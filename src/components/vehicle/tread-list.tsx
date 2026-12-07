import { ArrowDown, ArrowUp, Info, Minus } from "lucide-react";
import { formatCalendarDate } from "@/lib/vehicle/format";
import { LOW_TREAD_MM, isLowTread, type TreadDelta } from "@/lib/vehicle/tires";

/**
 * Tread readings of one set, newest first, with the change from the previous
 * reading (from the pure `treadDeltas()`). A decrease is neutral text, not
 * red; under 3.0 mm gets an informational note only (UX §6.2, no alerts).
 */
export function TreadList({ deltas }: { deltas: TreadDelta[] }) {
  if (deltas.length === 0) {
    return <p className="text-sm text-muted-foreground">No tread readings yet.</p>;
  }

  return (
    <ul className="divide-y rounded-xl border bg-card">
      {deltas.map(({ reading, previous, deltaMm }) => (
        <li key={reading.id} className="space-y-1 p-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-lg font-semibold tabular-nums">{reading.depthMm.toFixed(1)} mm</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatCalendarDate(reading.measuredOn)}
            </p>
          </div>
          {deltaMm !== null && previous && (
            <p className="inline-flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
              {deltaMm < 0 ? (
                <ArrowDown className="size-4" aria-hidden="true" />
              ) : deltaMm > 0 ? (
                <ArrowUp className="size-4" aria-hidden="true" />
              ) : (
                <Minus className="size-4" aria-hidden="true" />
              )}
              {deltaMm === 0
                ? "No change"
                : `${deltaMm > 0 ? "+" : "−"}${Math.abs(deltaMm).toFixed(1)} mm`}{" "}
              vs. {formatCalendarDate(previous.measuredOn)}
            </p>
          )}
          {isLowTread(reading.depthMm) && (
            <p className="inline-flex items-center gap-1 text-sm text-amber-700 dark:text-amber-300">
              <Info className="size-4" aria-hidden="true" />
              Low tread: under {LOW_TREAD_MM.toFixed(1)} mm
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
