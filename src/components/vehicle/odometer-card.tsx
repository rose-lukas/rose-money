"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { setOdometer } from "@/app/(rose)/vehicle/actions";
import { evaluateOdometer } from "@/lib/vehicle/odometer";
import { formatKm } from "@/lib/vehicle/format";
import { parseKm } from "@/lib/vehicle/validation";

interface OdometerCardProps {
  vehicleId: string;
  currentKm: number;
}

export function OdometerCard({ vehicleId, currentKm }: OdometerCardProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  // The reading the user is looking at; replaced when the server reports a newer one.
  const [seenKm, setSeenKm] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  const baseKm = seenKm ?? currentKm;
  const parsed = parseKm(value);
  const proposedKm = parsed.ok ? parsed.value : null;

  function openSheet() {
    setValue(String(currentKm));
    setSeenKm(null);
    setError(null);
    setConfirming(false);
    setOpen(true);
  }

  async function save(confirmRegression: boolean) {
    setLoading(true);
    setError(null);

    const formData = new FormData();
    formData.set("vehicle_id", vehicleId);
    formData.set("odometer", value);
    formData.set("expected_km", String(baseKm));
    if (confirmRegression) formData.set("confirm_regression", "1");

    try {
      const result = await setOdometer(formData);
      if ("success" in result) {
        setConfirming(false);
        setOpen(false);
        setStatus(`Odometer set to ${formatKm(result.currentKm)}.`);
      } else if ("needsConfirm" in result) {
        setConfirming(true);
      } else {
        setConfirming(false);
        setError(result.error);
        if (result.currentKm !== undefined) setSeenKm(result.currentKm);
      }
    } catch {
      setConfirming(false);
      setError("Couldn't update — check your connection and try again.");
    }
    setLoading(false);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    if (!parsed.ok) {
      setError(parsed.error);
      inputRef.current?.focus();
      return;
    }
    void save(false);
  }

  const decision = proposedKm === null ? null : evaluateOdometer(baseKm, proposedKm);
  const hint =
    decision?.kind === "raises" && proposedKm !== null
      ? `+${formatKm(proposedKm - baseKm)}`
      : decision?.kind === "regression"
        ? `Lower than the current ${formatKm(baseKm)}`
        : null;

  return (
    <section aria-labelledby="odometer-heading" className="rounded-xl border bg-card p-4">
      <h2 id="odometer-heading" className="text-sm font-medium text-muted-foreground">
        Odometer
      </h2>
      <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums break-words">
        {formatKm(currentKm)}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="touch" aria-haspopup="dialog" onClick={openSheet}>
          Update odometer
        </Button>
        {status && (
          <p role="status" className="text-sm text-muted-foreground">
            {status}
          </p>
        )}
      </div>

      <Sheet open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <SheetContent initialFocus={inputRef}>
          <SheetTitle>Update odometer</SheetTitle>
          <SheetDescription>Current: {formatKm(baseKm)}</SheetDescription>

          <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-busy={loading}>
            <div className="space-y-1.5">
              <label htmlFor="odometer-km" className="text-sm font-medium">
                Odometer (km)
              </label>
              <Input
                ref={inputRef}
                id="odometer-km"
                name="odometer"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                onFocus={(e) => e.currentTarget.select()}
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={[hint ? "odometer-hint" : null, error ? "odometer-error" : null]
                  .filter(Boolean)
                  .join(" ") || undefined}
              />
              {hint && (
                <p
                  id="odometer-hint"
                  className={
                    decision?.kind === "regression"
                      ? "text-sm text-amber-700 dark:text-amber-300"
                      : "text-sm text-muted-foreground"
                  }
                >
                  {hint}
                </p>
              )}
              {error && (
                <p id="odometer-error" role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" size="touch" className="w-full" disabled={loading}>
              {loading ? "Saving…" : "Save odometer"}
            </Button>
          </form>

          <AlertDialog open={confirming} onOpenChange={(next) => !loading && setConfirming(next)}>
            <AlertDialogContent initialFocus={keepRef} finalFocus={inputRef}>
              <AlertDialogTitle>Lower the odometer?</AlertDialogTitle>
              <AlertDialogDescription>
                Current is {formatKm(baseKm)}. Set it to {formatKm(proposedKm ?? 0)}?
              </AlertDialogDescription>
              <AlertDialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  className="border-destructive/40 text-destructive"
                  disabled={loading}
                  onClick={() => void save(true)}
                >
                  Set to {formatKm(proposedKm ?? 0)}
                </Button>
                <Button
                  ref={keepRef}
                  type="button"
                  size="touch"
                  disabled={loading}
                  onClick={() => setConfirming(false)}
                >
                  Keep {formatKm(baseKm)}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </SheetContent>
      </Sheet>
    </section>
  );
}
