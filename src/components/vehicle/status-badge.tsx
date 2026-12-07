import { CircleCheck, CircleDashed, Clock, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { statusLabel } from "@/lib/vehicle/status-text";
import type { ServiceStatus } from "@/lib/vehicle/types";

/**
 * The four maintenance states (UX §3). Never colour alone: every state has an
 * icon and a text label as well. Light and dark variants use the 800/900 (light)
 * and 300 (dark) shades for >= 4.5:1 text contrast. "No record" is deliberately
 * muted with a dashed border so it can't be read as overdue.
 */
export const STATUS_ICONS: Record<ServiceStatus, LucideIcon> = {
  ok: CircleCheck,
  due_soon: Clock,
  overdue: TriangleAlert,
  no_record: CircleDashed,
};

export const STATUS_TONES: Record<ServiceStatus, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  due_soon:
    "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  overdue:
    "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300",
  no_record: "border-dashed border-border bg-muted text-muted-foreground",
};

/** Icon + text label chip for one status. */
export function StatusBadge({ status, className }: { status: ServiceStatus; className?: string }) {
  const Icon = STATUS_ICONS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap",
        STATUS_TONES[status],
        className
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
