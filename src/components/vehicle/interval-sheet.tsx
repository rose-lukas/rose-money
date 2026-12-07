"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import {
  addInterval,
  resetIntervalToDefault,
  updateInterval,
} from "@/app/(rose)/vehicle/intervals/actions";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { differsFromDefault, formatIntervalSummary, getDefaultInterval, nextDuePreview } from "@/lib/vehicle/intervals";
import type { DoneRecord, FieldErrors, ServiceInterval } from "@/lib/vehicle/types";
import { validateInterval } from "@/lib/vehicle/validation";
import { FormField } from "./form-field";
import { fieldClass } from "./chip-classes";

export type IntervalSheetTarget =
  | { kind: "edit"; interval: ServiceInterval }
  | { kind: "add" };

interface IntervalSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: IntervalSheetTarget | null;
  vehicleId: string;
  /** Catalog services without an interval row (Add mode). */
  addable: { key: string; label: string }[];
  /** Last record per interval key (from the pure `pickLastDone`), for the next-due preview. */
  lastDoneByKey: Record<string, DoneRecord | null>;
  /** Called after a successful save/add/reset with a short confirmation. */
  onSaved: (message: string) => void;
}

/**
 * Edit or add a service interval (UX §6.3): "Every [km] km" and "Every [months]
 * months", each optional but at least one, "whichever comes first". Reset to
 * default is offered only when the values differ from the shipped default. The
 * copy states that intervals only drive status; there is nothing to schedule.
 */
export function IntervalSheet({ open, onOpenChange, target, ...rest }: IntervalSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        {target && <IntervalForm target={target} onClose={() => onOpenChange(false)} {...rest} />}
      </SheetContent>
    </Sheet>
  );
}

function IntervalForm({
  target,
  vehicleId,
  addable,
  lastDoneByKey,
  onSaved,
  onClose,
}: Omit<IntervalSheetProps, "open" | "onOpenChange" | "target"> & {
  target: IntervalSheetTarget;
  onClose: () => void;
}) {
  const isEdit = target.kind === "edit";
  const [serviceKey, setServiceKey] = useState(isEdit ? target.interval.serviceKey : (addable[0]?.key ?? ""));
  const [km, setKm] = useState(isEdit && target.interval.intervalKm !== null ? String(target.interval.intervalKm) : "");
  const [months, setMonths] = useState(
    isEdit && target.interval.intervalMonths !== null ? String(target.interval.intervalMonths) : ""
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const label = serviceLabel(serviceKey);
  const parsedNow = validateInterval({ km, months });
  const preview = parsedNow.ok ? nextDuePreview(parsedNow.value, lastDoneByKey[serviceKey] ?? null) : null;
  const canReset = isEdit && differsFromDefault(target.interval);
  const def = isEdit ? getDefaultInterval(serviceKey) : null;

  async function run(action: () => ReturnType<typeof updateInterval>, successMessage: string) {
    if (loading) return;
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      const result = await action();
      if ("success" in result) {
        onSaved(successMessage);
        onClose();
        return;
      }
      if ("error" in result) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.fieldErrors?.interval ? null : result.error);
      }
    } catch {
      setFormError("Couldn't save — check your connection and try again.");
    }
    setLoading(false);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    formData.set("vehicle_id", vehicleId);
    formData.set("service_key", serviceKey);
    if (isEdit) {
      void run(() => updateInterval(formData), `${label} interval saved.`);
    } else {
      void run(() => addInterval(formData), `${label} interval added.`);
    }
  }

  return (
    <>
      <SheetTitle>{isEdit ? "Edit interval" : "Add interval"}</SheetTitle>
      <SheetDescription>
        {isEdit
          ? `${label} · now ${formatIntervalSummary(target.interval)}`
          : "Pick a service and how often it should be done. Used only to show status on the dashboard."}
      </SheetDescription>

      <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-busy={loading}>
        {formError && (
          <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {formError}
          </div>
        )}
        {errors.interval && (
          <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {errors.interval}
          </div>
        )}

        {!isEdit && (
          <FormField id="interval-service" label="Service" error={errors.service_key}>
            {(d) => (
              <select
                id="interval-service"
                value={serviceKey}
                onChange={(e) => setServiceKey(e.target.value)}
                aria-invalid={errors.service_key ? true : undefined}
                aria-describedby={d}
                className={`${fieldClass} min-h-11`}
              >
                {addable.map((service) => (
                  <option key={service.key} value={service.key}>
                    {service.label}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}

        <FormField
          id="interval-km"
          label="Every … km"
          optional
          hint="Whichever comes first. Leave one blank to use only the other."
          error={errors.interval_km}
        >
          {(d) => (
            <Input
              id="interval-km"
              name="interval_km"
              value={km}
              onChange={(e) => setKm(e.target.value)}
              aria-invalid={errors.interval_km ? true : undefined}
              aria-describedby={d}
              inputMode="numeric"
              autoComplete="off"
              placeholder="8000"
            />
          )}
        </FormField>

        <FormField id="interval-months" label="Every … months" optional error={errors.interval_months}>
          {(d) => (
            <Input
              id="interval-months"
              name="interval_months"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
              aria-invalid={errors.interval_months ? true : undefined}
              aria-describedby={d}
              inputMode="numeric"
              autoComplete="off"
              placeholder="6"
            />
          )}
        </FormField>

        {preview && <p className="text-sm text-muted-foreground">{preview}</p>}

        <Button type="submit" size="touch" className="w-full" disabled={loading}>
          {loading ? "Saving…" : isEdit ? "Save interval" : "Add interval"}
        </Button>

        {canReset && def && (
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="w-full"
            disabled={loading}
            onClick={() =>
              void run(() => resetIntervalToDefault(vehicleId, serviceKey), `${label} reset to default.`)
            }
          >
            Reset to default ({formatIntervalSummary(def)})
          </Button>
        )}
      </form>
    </>
  );
}
