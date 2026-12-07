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
import { archiveTireSet } from "@/app/(rose)/vehicle/tires/actions";

interface ArchiveTireSetButtonProps {
  setId: string;
  vehicleId: string;
  setLabel: string;
  /** The set is on the vehicle: archiving is blocked (UX §6.2). */
  onVehicle: boolean;
}

/** Archive (never delete) behind a confirm `alertdialog` that names the set. */
export function ArchiveTireSetButton({
  setId,
  vehicleId,
  setLabel,
  onVehicle,
}: ArchiveTireSetButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("set_id", setId);
      formData.set("vehicle_id", vehicleId);
      const result = await archiveTireSet(formData);
      if ("success" in result) {
        router.push("/vehicle/tires?notice=archived");
        return; // keep the dialog busy while navigating
      }
      if ("error" in result) setError(result.error);
    } catch {
      setError("Couldn't archive — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-haspopup="dialog"
        disabled={onVehicle}
        aria-describedby={onVehicle ? "archive-blocked" : undefined}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Archive tire set
      </Button>
      {onVehicle && (
        <p id="archive-blocked" className="text-sm text-muted-foreground">
          Remove it from the vehicle first.
        </p>
      )}

      <AlertDialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <AlertDialogContent initialFocus={cancelRef}>
          <AlertDialogTitle>Archive {setLabel}?</AlertDialogTitle>
          <AlertDialogDescription>
            It will be hidden from your tire sets. Its installations, tread readings and rotations
            are kept.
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
              {loading ? "Archiving…" : "Archive tire set"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
