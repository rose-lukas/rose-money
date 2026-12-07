import Link from "next/link";
import { cn } from "@/lib/utils";
import { bannerCopy } from "@/lib/vehicle/status-text";
import type { StatusSummary } from "@/lib/vehicle/service-status";
import { STATUS_ICONS, STATUS_TONES } from "./status-badge";

/**
 * Overall maintenance status (UX §3/§4): the worst of the enabled intervals
 * that have a record. Icon + text + colour; "No service history yet" is the
 * muted dashed state, never red.
 */
export function StatusBanner({
  summary,
  hasIntervals,
}: {
  summary: StatusSummary;
  /** False when every interval is turned off. */
  hasIntervals: boolean;
}) {
  if (!hasIntervals) {
    return (
      <div className="rounded-xl border border-dashed bg-muted p-4 text-muted-foreground">
        <h2 id="status-heading" className="text-sm font-medium">
          Maintenance status
        </h2>
        <p className="mt-1 text-base font-semibold">All intervals are off — status is hidden.</p>
        <Link
          href="/vehicle/intervals"
          className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Edit intervals
        </Link>
      </div>
    );
  }

  const Icon = STATUS_ICONS[summary.overall];
  return (
    <div className={cn("rounded-xl border p-4", STATUS_TONES[summary.overall])}>
      <h2 id="status-heading" className="text-sm font-medium">
        Maintenance status
      </h2>
      <p className="mt-1 flex items-center gap-2 text-xl font-semibold">
        <Icon className="size-6 shrink-0" aria-hidden="true" />
        <span>{bannerCopy(summary)}</span>
      </p>
    </div>
  );
}
