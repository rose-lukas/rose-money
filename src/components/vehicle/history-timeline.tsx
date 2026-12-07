import Link from "next/link";
import {
  ChevronRight,
  CircleAlert,
  CircleDot,
  ClipboardList,
  Cog,
  RotateCw,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  describeEvent,
  eventHref,
  groupByMonth,
  type HistoryTypeFilter,
} from "@/lib/vehicle/history";
import type { HistoryEvent } from "@/lib/vehicle/types";
import { Highlight } from "./highlight";
import { IssueStatusChip } from "./issue-status-chip";

const ICONS: Record<HistoryTypeFilter, LucideIcon> = {
  maintenance: ClipboardList,
  rotation: RotateCw,
  tire: CircleDot,
  part: Cog,
  issue: CircleAlert,
};

const TINTS: Record<HistoryTypeFilter, string> = {
  maintenance: "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300",
  rotation: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
  tire: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
  part: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  issue: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
};

interface HistoryTimelineProps {
  events: readonly HistoryEvent[];
  /** The active search text, highlighted in each row. */
  query: string;
}

/**
 * The History timeline (FR-24, UX §7): newest first, grouped under month
 * subheaders. Each row is one link to the source record (`eventHref`) with a
 * tinted type icon (plus visually hidden type text), the one-line summary, the
 * second line, and the date · odometer meta (odometer omitted when there is none).
 */
export function HistoryTimeline({ events, query }: HistoryTimelineProps) {
  const groups = groupByMonth(events);
  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`month-${group.key}-${group.events.length}`}>
          <h2
            id={`month-${group.key}-${group.events.length}`}
            className="sticky top-14 z-10 -mx-1 bg-background/95 px-1 py-2 text-sm font-semibold text-muted-foreground backdrop-blur"
          >
            {group.label}
          </h2>
          <ul className="space-y-2">
            {group.events.map((event, index) => {
              const d = describeEvent(event);
              const Icon = ICONS[d.iconKey];
              return (
                <li key={`${event.eventType}-${event.sourceId}-${event.occurredOn}-${index}`}>
                  <Link
                    href={eventHref(event)}
                    className="flex min-h-14 items-start gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-full",
                        TINTS[d.iconKey]
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      <span className="sr-only">{d.typeLabel}: </span>
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="block font-medium break-words">
                        <Highlight text={d.summary} query={query} />
                      </span>
                      {d.secondary && (
                        <span className="line-clamp-2 block text-sm break-words text-muted-foreground">
                          <Highlight text={d.secondary} query={query} />
                        </span>
                      )}
                      <span className="block text-sm text-muted-foreground tabular-nums">
                        {d.meta}
                      </span>
                      {d.status && <IssueStatusChip status={d.status} className="mt-1" />}
                    </span>
                    <ChevronRight
                      className="mt-2 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
