"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { setIntervalEnabled } from "@/app/(rose)/vehicle/intervals/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { formatIntervalSummary, type IntervalEditorRow } from "@/lib/vehicle/intervals";
import { describeStatus } from "@/lib/vehicle/status-text";
import type { DoneRecord } from "@/lib/vehicle/types";
import { IntervalSheet, type IntervalSheetTarget } from "./interval-sheet";
import { StatusBadge } from "./status-badge";

interface IntervalListProps {
  vehicleId: string;
  /** From the pure `buildEditorRows()`: enabled worst-first, disabled last. */
  rows: IntervalEditorRow[];
  addable: { key: string; label: string }[];
  lastDoneByKey: Record<string, DoneRecord | null>;
}

/**
 * Service intervals (UX §6.3): each row opens the edit sheet; the switch turns
 * the interval on/off (off = skipped by status). Disabled rows are muted and
 * listed last. Intervals only drive status; nothing is scheduled or sent.
 */
export function IntervalList({ vehicleId, rows, addable, lastDoneByKey }: IntervalListProps) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<IntervalSheetTarget | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  function openSheet(next: IntervalSheetTarget) {
    setTarget(next);
    setError(null);
    setMessage("");
    setOpen(true);
  }

  async function toggle(serviceKey: string, enabled: boolean) {
    if (pendingKey) return;
    setPendingKey(serviceKey);
    setError(null);
    setMessage("");
    const label = serviceLabel(serviceKey);
    try {
      const result = await setIntervalEnabled(vehicleId, serviceKey, enabled);
      if ("success" in result) {
        setMessage(enabled ? `${label} is included in status.` : `${label} is left out of status.`);
      } else if ("error" in result) {
        setError(result.error);
      }
    } catch {
      setError("Couldn't update the interval — check your connection and try again.");
    }
    setPendingKey(null);
  }

  return (
    <>
      <div role="status" className="min-h-5 text-sm text-muted-foreground">
        {message}
      </div>
      {error && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <ul className="divide-y rounded-xl border bg-card px-4">
        {rows.map(({ interval, status }) => {
          const label = serviceLabel(interval.serviceKey);
          const reason = status ? describeStatus(status.result) : null;
          return (
            <li key={interval.id} className="flex items-center gap-2 py-1.5">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => openSheet({ kind: "edit", interval })}
                className="-mx-1 flex min-h-11 min-w-0 flex-1 flex-col items-start gap-1 rounded-lg px-1 py-1.5 text-left hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span
                  className={cn(
                    "font-medium break-words",
                    !interval.enabled && "text-muted-foreground"
                  )}
                >
                  {label}
                  <span className="sr-only">. Edit interval</span>
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  {formatIntervalSummary(interval)}
                </span>
                {status && reason ? (
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <StatusBadge status={status.result.status} />
                    <span className="text-sm">{reason.primary}</span>
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">Off — not part of status</span>
                )}
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={interval.enabled}
                aria-label={`Include ${label} in status`}
                disabled={pendingKey !== null}
                onClick={() => void toggle(interval.serviceKey, !interval.enabled)}
                className="group inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative h-6 w-11 rounded-full border transition-colors motion-reduce:transition-none",
                    interval.enabled ? "border-primary bg-primary" : "border-input bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-4.5 rounded-full bg-background shadow transition-[left] motion-reduce:transition-none",
                      interval.enabled ? "left-5" : "left-0.5"
                    )}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {addable.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-haspopup="dialog"
          onClick={() => openSheet({ kind: "add" })}
        >
          <Plus aria-hidden="true" />
          Add interval
        </Button>
      )}

      <IntervalSheet
        open={open}
        onOpenChange={setOpen}
        target={target}
        vehicleId={vehicleId}
        addable={addable}
        lastDoneByKey={lastDoneByKey}
        onSaved={setMessage}
      />
    </>
  );
}
