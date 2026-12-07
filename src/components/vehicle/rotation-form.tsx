"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { createRotation } from "@/app/(rose)/vehicle/tires/actions";
import { formatKm } from "@/lib/vehicle/format";
import { evaluateEntryOdometer } from "@/lib/vehicle/odometer";
import { ROTATION_PATTERNS, ROTATION_PATTERN_LABELS, tireSetLabel } from "@/lib/vehicle/tires";
import type { FieldErrors, RotationPattern, TireSet } from "@/lib/vehicle/types";
import { NOTES_MAX, TEXT_MAX, parseKm } from "@/lib/vehicle/validation";
import { chipClass, fieldClass } from "./chip-classes";
import { FormField } from "./form-field";

interface RotationFormProps {
  vehicleId: string;
  currentKm: number;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Sets that can be picked (not archived). */
  sets: TireSet[];
  /** The set on the vehicle (from `getActiveSet`), preselected; null = none. */
  defaultSetId: string | null;
  returnHref: string;
}

/** Record a tire rotation (FR-11): no per-tire position map. */
export function RotationForm({
  vehicleId,
  currentKm,
  today,
  sets,
  defaultSetId,
  returnHref,
}: RotationFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const odometerRef = useRef<HTMLInputElement>(null);
  const fixRef = useRef<HTMLButtonElement>(null);

  const [pattern, setPattern] = useState<RotationPattern | "">("");
  const [odometer, setOdometer] = useState(String(currentKm));
  const [rotatedOn, setRotatedOn] = useState(today);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmKm, setConfirmKm] = useState<number | null>(null);

  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const parsedOdometer = parseKm(odometer);
  const odometerKm = parsedOdometer.ok ? parsedOdometer.value : null;
  const decision = odometerKm === null ? null : evaluateEntryOdometer(currentKm, odometerKm, rotatedOn, today);
  const odometerHint =
    decision?.kind === "raises" && odometerKm !== null
      ? `+${formatKm(odometerKm - currentKm)} since the current reading`
      : decision?.kind === "regression"
        ? `Lower than the current ${formatKm(currentKm)}`
        : decision?.kind === "backdated"
          ? `Back-dated entry. Your current odometer (${formatKm(currentKm)}) won't change.`
          : null;

  async function submit(confirmRegression: boolean) {
    if (loading || !formRef.current) return;
    setErrors({});
    setFormError(null);
    setLoading(true);

    const formData = new FormData(formRef.current);
    if (confirmRegression) formData.set("confirm_regression", "1");

    try {
      const result = await createRotation(formData);
      if ("success" in result) {
        setConfirmKm(null);
        router.push(`${returnHref}?notice=rotation-saved`);
        return; // keep the button disabled while navigating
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

  const fieldProps = (name: string) => ({
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
  });

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
      noValidate
      className="space-y-5"
      aria-busy={loading}
    >
      <input type="hidden" name="vehicle_id" value={vehicleId} />

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      {sets.length > 0 && (
        <FormField id="tire_set_id" label="Tire set" error={errors.tire_set_id}>
          {(d) => (
            <select
              id="tire_set_id"
              {...fieldProps("tire_set_id")}
              aria-describedby={d}
              defaultValue={defaultSetId ?? ""}
              className={cn(fieldClass, "min-h-11")}
            >
              <option value="">No specific set</option>
              {sets.map((set) => (
                <option key={set.id} value={set.id}>
                  {tireSetLabel(set)} · {set.size}
                </option>
              ))}
            </select>
          )}
        </FormField>
      )}

      <FormField
        id="rotated_on"
        label="Date"
        hint="Logging past work? Pick the date it was done."
        error={errors.rotated_on}
      >
        {(d) => (
          <Input
            id="rotated_on"
            {...fieldProps("rotated_on")}
            aria-describedby={d}
            type="date"
            value={rotatedOn}
            onChange={(e) => setRotatedOn(e.target.value)}
            max={today}
            required
          />
        )}
      </FormField>

      <FormField
        id="odometer"
        label="Odometer (km)"
        hint={`Current: ${formatKm(currentKm)}`}
        error={errors.odometer}
      >
        {(d) => (
          <>
            <Input
              ref={odometerRef}
              id="odometer"
              {...fieldProps("odometer")}
              aria-describedby={
                [d, odometerHint ? "odometer-delta" : null].filter(Boolean).join(" ") || undefined
              }
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
              inputMode="numeric"
              autoComplete="off"
              required
            />
            {odometerHint && (
              <p
                id="odometer-delta"
                className={
                  decision?.kind === "regression"
                    ? "text-sm text-amber-700 dark:text-amber-300"
                    : "text-sm text-muted-foreground"
                }
              >
                {odometerHint}
              </p>
            )}
          </>
        )}
      </FormField>

      <fieldset
        aria-describedby={errors.pattern ? "pattern-error" : undefined}
        className="min-w-0 space-y-2"
      >
        <legend className="text-sm font-medium">Pattern</legend>
        <div className="grid grid-cols-2 gap-2">
          {ROTATION_PATTERNS.map((value) => (
            <label key={value} className="relative block min-w-0">
              <input
                type="radio"
                name="pattern"
                value={value}
                checked={pattern === value}
                onChange={() => setPattern(value)}
                className="peer sr-only"
              />
              <span className={chipClass}>
                {pattern === value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 break-words">{ROTATION_PATTERN_LABELS[value]}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.pattern && (
          <p id="pattern-error" className="text-sm text-destructive">
            {errors.pattern}
          </p>
        )}
      </fieldset>

      <FormField id="location" label="Location" optional hint="For example Home or the shop" error={errors.location}>
        {(d) => (
          <Input
            id="location"
            {...fieldProps("location")}
            aria-describedby={d}
            maxLength={TEXT_MAX}
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField id="notes" label="Notes" optional error={errors.notes}>
        {(d) => (
          <textarea
            id="notes"
            {...fieldProps("notes")}
            aria-describedby={d}
            rows={2}
            maxLength={NOTES_MAX}
            className={cn(fieldClass, "min-h-20")}
          />
        )}
      </FormField>

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={returnHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : "Save rotation"}
        </Button>
      </div>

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
              onClick={() => void submit(true)}
            >
              Save as past entry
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
    </form>
  );
}
