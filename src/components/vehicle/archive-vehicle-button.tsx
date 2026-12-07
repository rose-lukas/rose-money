"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { archiveVehicle } from "@/app/(rose)/vehicle/actions";

interface ArchiveVehicleButtonProps {
  vehicleId: string;
  vehicleName: string;
}

export function ArchiveVehicleButton({ vehicleId, vehicleName }: ArchiveVehicleButtonProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const result = await archiveVehicle(vehicleId);
      if ("success" in result) {
        setOpen(false);
      } else if ("error" in result) {
        setError(result.error);
      }
    } catch {
      setError("Couldn't archive — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Archive
        <span className="sr-only"> {vehicleName}</span>
      </Button>

      <AlertDialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <AlertDialogContent initialFocus={cancelRef}>
          <AlertDialogTitle>Archive {vehicleName}?</AlertDialogTitle>
          <AlertDialogDescription>
            It will disappear from the dashboard and vehicle selector. Its history is kept and
            stays viewable under Vehicles.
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
              {loading ? "Archiving…" : "Archive vehicle"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
