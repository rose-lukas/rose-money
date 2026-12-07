"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CarFront, Check, ChevronDown } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { selectVehicle } from "@/app/(rose)/vehicle/actions";
import { formatVehicleName } from "@/lib/vehicle/format";
import type { Vehicle } from "@/lib/vehicle/types";

interface VehicleChipProps {
  vehicles: Vehicle[];
  selectedId: string;
}

/**
 * Vehicle switcher (AD-13, UX §8). Rendered only with two or more active
 * vehicles; with one vehicle there is nothing to switch.
 */
export function VehicleChip({ vehicles, selectedId }: VehicleChipProps) {
  const [open, setOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  if (vehicles.length < 2) return null;

  async function choose(id: string) {
    if (id === selectedId) {
      setOpen(false);
      return;
    }
    setPendingId(id);
    setError(null);
    try {
      const result = await selectVehicle(id);
      if ("success" in result) {
        setOpen(false);
      } else if ("error" in result) {
        setError(result.error);
      }
    } catch {
      setError("Couldn't switch vehicles. Check your connection and try again.");
    }
    setPendingId(null);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const options = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []
    );
    const index = options.findIndex((o) => o === document.activeElement);
    let next = index;
    if (e.key === "ArrowDown") next = Math.min(options.length - 1, index + 1);
    if (e.key === "ArrowUp") next = Math.max(0, index - 1);
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = options.length - 1;
    options[next]?.focus();
  }

  const selected = vehicles.find((v) => v.id === selectedId);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <CarFront className="size-4" aria-hidden="true" />
        <span>Switch vehicle</span>
        <ChevronDown className="size-4" aria-hidden="true" />
      </button>

      <Sheet open={open} onOpenChange={(next) => pendingId === null && setOpen(next)}>
        <SheetContent
          initialFocus={() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]') ?? true}
        >
          <SheetTitle>Choose vehicle</SheetTitle>
          <SheetDescription>
            Showing {selected ? formatVehicleName(selected) : "a vehicle"}.
          </SheetDescription>
          <div
            ref={listRef}
            role="listbox"
            aria-label="Vehicles"
            onKeyDown={onKeyDown}
            className="mt-3 space-y-1"
          >
            {vehicles.map((v) => {
              const isSelected = v.id === selectedId;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  disabled={pendingId !== null}
                  onClick={() => choose(v.id)}
                  className={cn(
                    "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-base outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
                    isSelected && "bg-muted font-medium"
                  )}
                >
                  <span className="min-w-0 break-words">{formatVehicleName(v)}</span>
                  {isSelected && <Check className="size-5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <Link
            href="/vehicle/vehicles"
            onClick={() => setOpen(false)}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Manage vehicles
          </Link>
        </SheetContent>
      </Sheet>
    </>
  );
}
