"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteMaintenance } from "@/app/(rose)/vehicle/log/actions";
import { formatCurrency } from "@/lib/format";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import type { MaintenanceEntry } from "@/lib/vehicle/types";

interface DeleteMaintenanceButtonProps {
  entry: MaintenanceEntry;
  /** List to return to after deleting. */
  returnHref: string;
}

/** Destructive action behind a confirm `alertdialog` that names the entry (UX §9, §10). */
export function DeleteMaintenanceButton({ entry, returnHref }: DeleteMaintenanceButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const name = `${serviceLabel(entry.serviceKey)} · ${formatCalendarDate(entry.performedOn)}`;

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("entry_id", entry.id);
      formData.set("vehicle_id", entry.vehicleId);
      const result = await deleteMaintenance(formData);
      if ("success" in result) {
        router.push(`${returnHref}?deleted=1`);
        return; // keep the dialog busy while navigating
      }
      if ("error" in result) setError(result.error);
    } catch {
      setError("Couldn't delete — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="touch"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Delete entry
      </Button>

      <AlertDialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <AlertDialogContent initialFocus={cancelRef}>
          <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
          <AlertDialogDescription>
            {name} at {formatKm(entry.odometerKm)}
            {entry.costCad ? `, ${formatCurrency(entry.costCad)}` : ""} will be removed, along with
            its cost. The vehicle&apos;s odometer stays as it is.
          </AlertDialogDescription>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              size="touch"
              disabled={loading}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="touch"
              disabled={loading}
              onClick={confirm}
            >
              {loading ? "Deleting…" : "Delete entry"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
