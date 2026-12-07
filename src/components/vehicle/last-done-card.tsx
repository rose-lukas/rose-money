import Link from "next/link";
import { CircleDashed } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MAINTENANCE_TYPE_LABELS, serviceLabel } from "@/lib/vehicle/catalog";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import type { LastPerType } from "@/lib/vehicle/service-status";

/**
 * Dashboard "Last done" list (FR-4): last entry per Service Type, from the
 * pure `lastPerServiceType()`. Never-logged types read "No record" (icon +
 * text + dashed border, never colour alone; UX §3).
 */
export function LastDoneCard({ rows }: { rows: LastPerType[] }) {
  const hasAny = rows.some((row) => row.last !== null);

  return (
    <section aria-labelledby="last-done-heading" className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="last-done-heading" className="text-sm font-medium text-muted-foreground">
          Last done
        </h2>
        <Link
          href="/vehicle/log"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          See all
          <span className="sr-only"> maintenance entries</span>
        </Link>
      </div>

      <ul className="mt-1 divide-y">
        {rows.map(({ serviceType, last }) => {
          const typeLabel = MAINTENANCE_TYPE_LABELS[serviceType];
          if (!last) {
            return (
              <li
                key={serviceType}
                className="flex min-h-11 items-center justify-between gap-3 py-2"
              >
                <span className="font-medium">{typeLabel}</span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-dashed px-2 py-0.5 text-sm text-muted-foreground">
                  <CircleDashed className="size-4" aria-hidden="true" />
                  No record
                </span>
              </li>
            );
          }

          const subtype = serviceLabel(last.serviceKey);
          return (
            <li key={serviceType}>
              <Link
                href={`/vehicle/log?type=${serviceType}`}
                className="flex min-h-11 items-center justify-between gap-3 py-2 hover:bg-muted/50"
              >
                <span className="min-w-0">
                  <span className="font-medium break-words">{typeLabel}</span>
                  {subtype !== typeLabel && (
                    <span className="block text-sm text-muted-foreground break-words">{subtype}</span>
                  )}
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  <span className="block">{formatCalendarDate(last.performedOn)}</span>
                  <span className="block text-muted-foreground">{formatKm(last.odometerKm)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {!hasAny && (
        <Link
          href="/vehicle/log/new"
          className={cn(buttonVariants({ size: "touch" }), "mt-3 w-full")}
        >
          Log maintenance
        </Link>
      )}
    </section>
  );
}
