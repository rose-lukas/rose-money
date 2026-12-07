import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { ROTATION_PATTERN_LABELS, tireSetLabel } from "@/lib/vehicle/tires";
import type { TireRotation, TireSet } from "@/lib/vehicle/types";

/** Rotations, newest first (order comes from the query / pure baseline ordering). */
export function RotationList({
  rotations,
  sets,
}: {
  rotations: TireRotation[];
  /** For labelling each rotation's set. */
  sets: TireSet[];
}) {
  if (rotations.length === 0) {
    return <p className="text-sm text-muted-foreground">No rotations yet.</p>;
  }

  const setsById = new Map(sets.map((set) => [set.id, set]));

  return (
    <ul className="divide-y rounded-xl border bg-card">
      {rotations.map((rotation) => {
        const set = rotation.tireSetId ? setsById.get(rotation.tireSetId) : undefined;
        const details = [
          set ? tireSetLabel(set) : null,
          rotation.location,
        ].filter(Boolean);
        return (
          <li key={rotation.id} className="space-y-0.5 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{ROTATION_PATTERN_LABELS[rotation.pattern]}</p>
              <p className="shrink-0 text-sm text-muted-foreground tabular-nums">
                {formatCalendarDate(rotation.performedOn)}
              </p>
            </div>
            <p className="text-sm text-muted-foreground tabular-nums">
              {formatKm(rotation.odometerKm)}
            </p>
            {details.length > 0 && (
              <p className="text-sm text-muted-foreground break-words">{details.join(" · ")}</p>
            )}
            {rotation.notes && (
              <p className="text-sm break-words whitespace-pre-line">{rotation.notes}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
