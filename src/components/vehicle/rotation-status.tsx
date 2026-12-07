import { CircleDashed } from "lucide-react";
import { formatKm } from "@/lib/vehicle/format";

/**
 * "Last rotation: 4,120 km ago" or the dashed "No record" state (UX §3). The
 * figure comes from the pure `kmSinceLastRotation()`; shared by the Tires
 * screen and the dashboard card so they can't disagree.
 */
export function RotationStatus({ km }: { km: number | null }) {
  if (km === null) {
    return (
      <p className="inline-flex items-center gap-1.5 rounded-md border border-dashed px-2 py-0.5 text-sm text-muted-foreground">
        <CircleDashed className="size-4" aria-hidden="true" />
        Rotation: No record
      </p>
    );
  }
  return (
    <p className="text-sm">
      <span className="text-muted-foreground">Last rotation: </span>
      <span className="font-medium tabular-nums">{formatKm(km)} ago</span>
    </p>
  );
}
