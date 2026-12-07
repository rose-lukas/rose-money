import { CircleAlert, CircleCheck, Stethoscope, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { issueStatusLabel } from "@/lib/vehicle/issues";
import type { IssueStatus } from "@/lib/vehicle/types";

/**
 * Issue status chips (UX §3): a neutral-ish outline set, deliberately different
 * from the maintenance status colours so they don't read as Overdue / OK.
 * Open = red outline, Diagnosing = amber outline, Resolved = emerald outline on
 * a muted fill. Icon + label always, never colour alone.
 */
const ICONS: Record<IssueStatus, LucideIcon> = {
  open: CircleAlert,
  diagnosing: Stethoscope,
  resolved: CircleCheck,
};

const TONES: Record<IssueStatus, string> = {
  open: "border-red-300 bg-background text-red-800 dark:border-red-800 dark:text-red-300",
  diagnosing: "border-amber-300 bg-background text-amber-900 dark:border-amber-700 dark:text-amber-300",
  resolved: "border-emerald-200 bg-muted text-emerald-800 dark:border-emerald-800 dark:text-emerald-300",
};

export function IssueStatusChip({ status, className }: { status: IssueStatus; className?: string }) {
  const Icon = ICONS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap",
        TONES[status],
        className
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {issueStatusLabel(status)}
    </span>
  );
}
