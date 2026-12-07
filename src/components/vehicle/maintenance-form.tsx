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
import { createMaintenance, updateMaintenance } from "@/app/(rose)/vehicle/log/actions";
import { serviceChipGroups } from "@/lib/vehicle/catalog";
import { formatKm } from "@/lib/vehicle/format";
import { MAX_SERVICES_PER_ENTRY } from "@/lib/vehicle/multi-service";
import { evaluateEntryOdometer } from "@/lib/vehicle/odometer";
import type { FieldErrors, MaintenanceEntry } from "@/lib/vehicle/types";
import { NOTES_MAX, TEXT_MAX, parseKm } from "@/lib/vehicle/validation";
import { FormField } from "./form-field";
import { DeleteMaintenanceButton } from "./delete-maintenance-button";

interface MaintenanceFormProps {
  vehicleId: string;
  /** The vehicle's current odometer: prefill, caption and regression hint. */
  currentKm: number;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Present when editing. */
  entry?: MaintenanceEntry;
  /** Service keys to preselect on a new entry (`?service=` / `?services=`, already whitelisted). */
  initialServiceKeys?: readonly string[];
  /** Where Cancel goes and where a successful save returns to. */
  returnHref: string;
}

const groups = serviceChipGroups();

const chipBase =
  "flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-input bg-background px-3 py-2 text-center text-base transition-colors sm:text-sm " +
  "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground " +
  "peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 hover:bg-muted peer-checked:hover:bg-primary/90";

/** Button chips (multi-select): same look as the radio chips, driven by aria-pressed. */
const toggleChip =
  "w-full min-w-0 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 " +
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90";

export function MaintenanceForm({
  vehicleId,
  currentKm,
  today,
  entry,
  initialServiceKeys,
  returnHref,
}: MaintenanceFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const odometerRef = useRef<HTMLInputElement>(null);
  const fixRef = useRef<HTMLButtonElement>(null);
  const isEdit = Boolean(entry);

  // Edit mode is one service (one row). A new entry may select several (one row each).
  const [serviceKeys, setServiceKeys] = useState<string[]>(
    entry ? [entry.serviceKey] : [...(initialServiceKeys ?? [])]
  );
  const multiple = !isEdit && serviceKeys.length > 1;

  function toggleService(key: string) {
    setServiceKeys((prev) => {
      if (prev.includes(key)) return prev.filter((k) => k !== key);
      return prev.length >= MAX_SERVICES_PER_ENTRY ? prev : [...prev, key];
    });
  }
  const [odometer, setOdometer] = useState(String(entry?.odometerKm ?? currentKm));
  const [performedOn, setPerformedOn] = useState(entry?.performedOn ?? today);
  const [who, setWho] = useState<"diy" | "shop">(entry && !entry.isDiy ? "shop" : "diy");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmKm, setConfirmKm] = useState<number | null>(null);

  // Move focus to the first invalid field after a failed submit.
  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  const parsedOdometer = parseKm(odometer);
  const odometerKm = parsedOdometer.ok ? parsedOdometer.value : null;
  const decision = odometerKm === null ? null : evaluateEntryOdometer(currentKm, odometerKm, performedOn, today);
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
      const result = entry ? await updateMaintenance(formData) : await createMaintenance(formData);

      if ("success" in result) {
        setConfirmKm(null);
        // Ids come from the server action (uuids); the list page re-validates them.
        const saved = result.entryIds.join(",");
        router.push(`${returnHref}?saved=${saved}`);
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

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submit(false);
  }

  const fieldProps = (name: string) => ({
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
  });

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <input type="hidden" name="vehicle_id" value={vehicleId} />
      {entry && <input type="hidden" name="entry_id" value={entry.id} />}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      {/* 1. What was done: one tap sets Type + Subtype (the type is derived server-side). */}
      <fieldset
        aria-describedby={errors.service_key ? "service-error" : undefined}
        className="min-w-0 space-y-3"
      >
        <legend className="text-sm font-medium">
          What was done
          {!isEdit && <span className="font-normal text-muted-foreground"> (pick one or more)</span>}
        </legend>
        {groups.map((group) => (
          <div key={group.type} role="group" aria-labelledby={`type-${group.type}`}>
            <p id={`type-${group.type}`} className="mb-1.5 text-xs font-medium text-muted-foreground">
              {group.label}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {group.services.map((service) => {
                const checked = serviceKeys.includes(service.key);
                if (!isEdit) {
                  // New entry: toggle chips (multi-select).
                  return (
                    <button
                      key={service.key}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleService(service.key)}
                      className={cn(chipBase, toggleChip)}
                    >
                      {checked && <Check className="size-4 shrink-0" aria-hidden="true" />}
                      <span className="min-w-0 break-words">{service.label}</span>
                    </button>
                  );
                }
                return (
                  <label key={service.key} className="relative block min-w-0">
                    <input
                      type="radio"
                      name="service_key"
                      value={service.key}
                      checked={checked}
                      onChange={() => setServiceKeys([service.key])}
                      className="peer sr-only"
                    />
                    <span className={chipBase}>
                      {checked && <Check className="size-4 shrink-0" aria-hidden="true" />}
                      <span className="min-w-0 break-words">{service.label}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        {/* One service_key per selected chip; the server writes one row each. */}
        {!isEdit && serviceKeys.map((key) => <input key={key} type="hidden" name="service_key" value={key} />)}
        {!isEdit && (
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {serviceKeys.length === 0
              ? "Select at least one."
              : `${serviceKeys.length} selected${
                  serviceKeys.length >= MAX_SERVICES_PER_ENTRY ? " (maximum)" : ""
                }`}
          </p>
        )}
        {errors.service_key && (
          <p id="service-error" className="text-sm text-destructive">
            {errors.service_key}
          </p>
        )}
      </fieldset>

      {/* 2. Odometer */}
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

      {/* 3. Date */}
      <FormField
        id="performed_on"
        label="Date"
        hint="Logging past work? Pick the date it was done."
        error={errors.performed_on}
      >
        {(d) => (
          <Input
            id="performed_on"
            {...fieldProps("performed_on")}
            aria-describedby={d}
            type="date"
            value={performedOn}
            onChange={(e) => setPerformedOn(e.target.value)}
            max={today}
            required
          />
        )}
      </FormField>

      {/* 4. Cost */}
      <FormField
        id="cost"
        label={multiple ? "Total cost (CAD)" : "Cost (CAD)"}
        optional
        hint={multiple ? "Enter the total cost once for the whole visit" : undefined}
        error={errors.cost}
      >
        {(d) => (
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            >
              $
            </span>
            <Input
              id="cost"
              {...fieldProps("cost")}
              aria-describedby={d}
              defaultValue={entry?.costCad != null ? entry.costCad.toFixed(2) : ""}
              inputMode="decimal"
              autoComplete="off"
              className="pl-7"
            />
          </div>
        )}
      </FormField>

      {/* 5. Who */}
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-medium">Who did it</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: "diy", label: "DIY" },
              { value: "shop", label: "Shop" },
            ] as const
          ).map((option) => (
            <label key={option.value} className="relative block">
              <input
                type="radio"
                name="who"
                value={option.value}
                checked={who === option.value}
                onChange={() => setWho(option.value)}
                className="peer sr-only"
              />
              <span className={chipBase}>
                {who === option.value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                {option.label}
              </span>
            </label>
          ))}
        </div>
        {who === "shop" && (
          <FormField id="vendor" label="Vendor" optional error={errors.vendor}>
            {(d) => (
              <Input
                id="vendor"
                {...fieldProps("vendor")}
                aria-describedby={d}
                defaultValue={entry?.vendor ?? ""}
                maxLength={TEXT_MAX}
                autoComplete="off"
              />
            )}
          </FormField>
        )}
      </fieldset>

      {/* 6. Notes */}
      <FormField id="notes" label="Notes" optional error={errors.notes}>
        {(d) => (
          <textarea
            id="notes"
            {...fieldProps("notes")}
            aria-describedby={d}
            defaultValue={entry?.notes ?? ""}
            rows={2}
            maxLength={NOTES_MAX}
            className="min-h-20 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 sm:text-sm dark:bg-input/30"
          />
        )}
      </FormField>

      {entry && (
        <div className="border-t pt-4">
          <DeleteMaintenanceButton entry={entry} returnHref={returnHref} />
        </div>
      )}

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={returnHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading
            ? "Saving…"
            : isEdit
              ? "Save changes"
              : multiple
                ? `Save ${serviceKeys.length} entries`
                : "Save entry"}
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
