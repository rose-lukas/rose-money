"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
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
import { installTireSet, removeTireSet } from "@/app/(rose)/vehicle/tires/actions";
import { formatKm } from "@/lib/vehicle/format";
import { evaluateOdometer } from "@/lib/vehicle/odometer";
import type { FieldErrors } from "@/lib/vehicle/types";
import { parseKm } from "@/lib/vehicle/validation";
import { FormField } from "./form-field";

interface TireMountSheetProps {
  mode: "install" | "remove";
  /** The set being installed (install) or taken off (remove). */
  tireSetId: string;
  tireSetLabel: string;
  /** Install only: the set currently on the car, which the swap takes off. */
  outgoing?: { label: string; accumulatedKm: number } | null;
  currentKm: number;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Visible text of the button that opens the sheet. */
  triggerLabel: string;
  triggerVariant?: "default" | "outline";
}

/**
 * Install, swap or remove a tire set in one sheet (UX-DR6). With another set on
 * the car the sheet shows the swap summary and a single "Swap tires" button;
 * the date and odometer apply to both the removal and the install.
 */
export function TireMountSheet({
  mode,
  tireSetId,
  tireSetLabel,
  outgoing,
  currentKm,
  today,
  triggerLabel,
  triggerVariant = "outline",
}: TireMountSheetProps) {
  const router = useRouter();
  const odometerRef = useRef<HTMLInputElement>(null);
  const fixRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [odometer, setOdometer] = useState(String(currentKm));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmKm, setConfirmKm] = useState<number | null>(null);

  const swapping = mode === "install" && Boolean(outgoing);
  const submitLabel = mode === "remove" ? "Remove tires" : swapping ? "Swap tires" : "Install";
  const title =
    mode === "remove" ? `Remove ${tireSetLabel}` : swapping ? "Swap tires" : `Install ${tireSetLabel}`;

  const parsed = parseKm(odometer);
  const odometerKm = parsed.ok ? parsed.value : null;
  const regressionHint =
    odometerKm !== null && evaluateOdometer(currentKm, odometerKm).kind === "regression"
      ? `Lower than the current ${formatKm(currentKm)}`
      : null;

  function openSheet() {
    setOdometer(String(currentKm));
    setErrors({});
    setFormError(null);
    setConfirmKm(null);
    setOpen(true);
  }

  async function submit(form: HTMLFormElement, confirmRegression: boolean) {
    if (loading) return;
    setErrors({});
    setFormError(null);
    setLoading(true);

    const formData = new FormData(form);
    formData.set("tire_set_id", tireSetId);
    if (swapping) formData.set("remove_current", "1");
    if (confirmRegression) formData.set("confirm_regression", "1");

    try {
      const result = mode === "remove" ? await removeTireSet(formData) : await installTireSet(formData);
      if ("success" in result) {
        setConfirmKm(null);
        setOpen(false);
        const notice = mode === "remove" ? "removed" : swapping ? "swapped" : "installed";
        router.push(`/vehicle/tires?notice=${notice}`);
        setLoading(false);
        return;
      }
      if ("needsConfirm" in result) {
        setConfirmKm(result.currentKm);
      } else {
        setConfirmKm(null);
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
      }
    } catch {
      setConfirmKm(null);
      setFormError("Couldn't save — check your connection and try again.");
    }
    setLoading(false);
  }

  const formId = `mount-${mode}-${tireSetId}`;

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size="touch"
        aria-haspopup="dialog"
        onClick={openSheet}
      >
        {triggerLabel}
        <span className="sr-only"> {tireSetLabel}</span>
      </Button>

      <Sheet open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <SheetContent initialFocus={odometerRef}>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            {mode === "remove"
              ? "Takes this set off the vehicle."
              : swapping
                ? "One step: the current set comes off and this one goes on."
                : "Puts this set on the vehicle."}
          </SheetDescription>

          {swapping && outgoing && (
            <div
              className="mt-4 space-y-2 rounded-lg border bg-muted/40 p-3 text-sm"
              aria-label="Swap summary"
              role="group"
            >
              <p className="flex flex-wrap items-center gap-x-2">
                <span className="font-medium break-words">{outgoing.label}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>removed</span>
                <span className="text-muted-foreground tabular-nums">
                  (accumulated {formatKm(outgoing.accumulatedKm)})
                </span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2">
                <span className="font-medium break-words">{tireSetLabel}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>installed</span>
              </p>
              <p className="text-muted-foreground">Both use the date and odometer below.</p>
            </div>
          )}

          <form
            id={formId}
            onSubmit={(e) => {
              e.preventDefault();
              void submit(e.currentTarget, false);
            }}
            noValidate
            className="mt-4 space-y-4"
            aria-busy={loading}
          >
            {formError && (
              <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </div>
            )}

            <FormField id={`${formId}-date`} label="Date" error={errors.performed_on}>
              {(d) => (
                <Input
                  id={`${formId}-date`}
                  name="performed_on"
                  aria-invalid={errors.performed_on ? true : undefined}
                  aria-describedby={d}
                  type="date"
                  defaultValue={today}
                  max={today}
                  required
                />
              )}
            </FormField>

            <FormField
              id={`${formId}-odometer`}
              label="Odometer (km)"
              hint={`Current: ${formatKm(currentKm)}`}
              error={errors.odometer}
            >
              {(d) => (
                <>
                  <Input
                    ref={odometerRef}
                    id={`${formId}-odometer`}
                    name="odometer"
                    aria-invalid={errors.odometer ? true : undefined}
                    aria-describedby={
                      [d, regressionHint ? `${formId}-lower` : null].filter(Boolean).join(" ") ||
                      undefined
                    }
                    value={odometer}
                    onChange={(e) => setOdometer(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    inputMode="numeric"
                    autoComplete="off"
                    required
                  />
                  {regressionHint && (
                    <p
                      id={`${formId}-lower`}
                      className="text-sm text-amber-700 dark:text-amber-300"
                    >
                      {regressionHint}
                    </p>
                  )}
                </>
              )}
            </FormField>

            <Button type="submit" size="touch" className="w-full" disabled={loading}>
              {loading ? "Saving…" : submitLabel}
            </Button>
          </form>

          <AlertDialog
            open={confirmKm !== null}
            onOpenChange={(next) => !loading && !next && setConfirmKm(null)}
          >
            <AlertDialogContent initialFocus={fixRef} finalFocus={odometerRef}>
              <AlertDialogTitle>Odometer lower than current?</AlertDialogTitle>
              <AlertDialogDescription>
                You entered {formatKm(odometerKm ?? 0)}. This vehicle is at{" "}
                {formatKm(confirmKm ?? currentKm)}.
              </AlertDialogDescription>
              <AlertDialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  disabled={loading}
                  onClick={() => {
                    const form = document.getElementById(formId);
                    if (form instanceof HTMLFormElement) void submit(form, true);
                  }}
                >
                  Use this reading
                </Button>
                <Button
                  ref={fixRef}
                  type="button"
                  size="touch"
                  disabled={loading}
                  onClick={() => setConfirmKm(null)}
                >
                  Fix value
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </SheetContent>
      </Sheet>
    </>
  );
}
