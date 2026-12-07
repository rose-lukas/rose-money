"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { statusRowHref } from "@/lib/vehicle/intervals";
import type { ServiceStatusRow } from "@/lib/vehicle/service-status";
import { describeStatus } from "@/lib/vehicle/status-text";
import { StatusBadge } from "./status-badge";

/** Rows shown before "Show all"; overdue / due soon rows are always shown (UX §4). */
const COLLAPSED_ROWS = 4;

/**
 * Worst-first list of the enabled intervals with plain-words reasons (FR-4,
 * UX §4). `rows` come from the pure `buildServiceStatusRows()` (already sorted
 * worst first), so the dashboard and the intervals screen can't disagree.
 */
export function StatusList({ rows }: { rows: ServiceStatusRow[] }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();

  const urgent = rows.filter(
    (row) => row.result.status === "overdue" || row.result.status === "due_soon"
  ).length;
  const collapsedCount = Math.max(COLLAPSED_ROWS, urgent);
  const canToggle = rows.length > collapsedCount;
  const visible = expanded || !canToggle ? rows : rows.slice(0, collapsedCount);

  return (
    <section aria-label="Services" className="rounded-xl border bg-card p-4">
      {rows.length > 0 && (
        <ul id={listId} className="divide-y">
          {visible.map((row) => {
            const { interval, lastDone, result } = row;
            const reason = describeStatus(result);
            return (
              <li key={interval.id}>
                <Link
                  href={statusRowHref(interval.serviceKey)}
                  className="flex min-h-11 items-start justify-between gap-3 py-2.5 hover:bg-muted/50"
                >
                  <span className="min-w-0 space-y-1">
                    <span className="block font-medium break-words">
                      {serviceLabel(interval.serviceKey)}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <StatusBadge status={result.status} />
                      <span className="text-sm">{reason.primary}</span>
                    </span>
                    {reason.secondary && (
                      <span className="block text-sm text-muted-foreground">{reason.secondary}</span>
                    )}
                  </span>
                  {lastDone && (
                    <span className="shrink-0 text-right text-sm tabular-nums">
                      <span className="sr-only">Last done </span>
                      <span className="block">{formatCalendarDate(lastDone.performedOn)}</span>
                      <span className="block text-muted-foreground">
                        {formatKm(lastDone.odometerKm)}
                      </span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        {canToggle ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((value) => !value)}
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {expanded ? "Show fewer" : `Show all (${rows.length})`}
          </button>
        ) : (
          <span />
        )}
        <Link
          href="/vehicle/intervals"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          Edit intervals
        </Link>
      </div>
    </section>
  );
}
