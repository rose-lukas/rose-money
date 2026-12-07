"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { createPart, replacePart, updatePart } from "@/app/(rose)/vehicle/parts/actions";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { evaluateEntryOdometer, evaluateOdometer } from "@/lib/vehicle/odometer";
import { PART_CATEGORIES, partCategoryLabel, partLabel } from "@/lib/vehicle/parts";
import type { FieldErrors, Part } from "@/lib/vehicle/types";
import { NOTES_MAX, TEXT_MAX, parseKm } from "@/lib/vehicle/validation";
import { fieldClass } from "./chip-classes";
import { FormField } from "./form-field";

export interface MaintenanceLinkOption {
  id: string;
  label: string;
}

interface PartFormProps {
  mode: "new" | "edit" | "replace";
  vehicleId: string;
  /** The vehicle's current odometer: prefill for new/replace, and the regression baseline. */
  currentKm: number;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Present when editing. */
  part?: Part;
  /** Present when replacing: the part being replaced (prefills category and brand). */
  replaces?: Part;
  /** Recent maintenance entries to link to (optional). */
  maintenanceOptions: MaintenanceLinkOption[];
  /** Where Cancel goes. */
  cancelHref: string;
}

export function PartForm({
  mode,
  vehicleId,
  currentKm,
  today,
  part,
  replaces,
  maintenanceOptions,
  cancelHref,
}: PartFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const odometerRef = useRef<HTMLInputElement>(null);
  const fixRef = useRef<HTMLButtonElement>(null);

  const [odometer, setOdometer] = useState(
    mode === "edit" ? String(part?.installedOdometerKm ?? "") : String(currentKm)
  );
  const [installedOn, setInstalledOn] = useState(part?.installedOn ?? today);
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
  // The replace RPC enforces the stricter rule (no back-dating); new/edit are date-aware.
  const decision =
    odometerKm === null
      ? null
      : mode === "replace"
        ? evaluateOdometer(currentKm, odometerKm)
        : evaluateEntryOdometer(currentKm, odometerKm, installedOn, today);
  const regression = decision?.kind === "regression";
  const backdated = decision?.kind === "backdated";
  const odometerHint = regression
    ? `Lower than the current ${formatKm(currentKm)}`
    : backdated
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
      const result =
        mode === "edit"
          ? await updatePart(formData)
          : mode === "replace"
            ? await replacePart(formData)
            : await createPart(formData);

      if ("success" in result) {
        setConfirmKm(null);
        router.push(
          mode === "new"
            ? "/vehicle/parts?notice=part-added"
            : `/vehicle/parts/${result.partId}?notice=${mode === "edit" ? "part-saved" : "part-replaced"}`
        );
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

  const source = part ?? undefined;
  const submitLabel =
    mode === "edit" ? "Save changes" : mode === "replace" ? "Replace part" : "Add part";

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <input type="hidden" name="vehicle_id" value={vehicleId} />
      {part && mode === "edit" && <input type="hidden" name="part_id" value={part.id} />}
      {replaces && mode === "replace" && (
        <input type="hidden" name="old_part_id" value={replaces.id} />
      )}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      {replaces && mode === "replace" && (
        <p className="rounded-lg border bg-muted/50 p-3 text-sm">
          <span className="font-medium">Replaces: {partLabel(replaces)}</span>{" "}
          <span className="text-muted-foreground">
            (installed {formatCalendarDate(replaces.installedOn)}
            {replaces.installedOdometerKm !== null
              ? ` · ${formatKm(replaces.installedOdometerKm)}`
              : ""}
            ). It will be marked replaced on the date and odometer you enter here.
          </span>
        </p>
      )}

      <FormField id="category" label="Category" error={errors.category}>
        {(d) => (
          <select
            id="category"
            {...fieldProps("category")}
            aria-describedby={d}
            defaultValue={source?.category ?? replaces?.category ?? ""}
            className={cn(fieldClass, "min-h-11")}
            required
          >
            <option value="" disabled>
              Choose a category
            </option>
            {PART_CATEGORIES.map((key) => (
              <option key={key} value={key}>
                {partCategoryLabel(key)}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField id="brand" label="Brand" error={errors.brand}>
        {(d) => (
          <Input
            id="brand"
            {...fieldProps("brand")}
            aria-describedby={d}
            defaultValue={source?.brand ?? replaces?.brand ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
            required
          />
        )}
      </FormField>

      <FormField id="model" label="Model" optional error={errors.model}>
        {(d) => (
          <Input
            id="model"
            {...fieldProps("model")}
            aria-describedby={d}
            defaultValue={source?.model ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField id="part_number" label="Part number" optional error={errors.part_number}>
        {(d) => (
          <Input
            id="part_number"
            {...fieldProps("part_number")}
            aria-describedby={d}
            defaultValue={source?.partNumber ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="font-mono"
          />
        )}
      </FormField>

      <FormField
        id="installed_on"
        label="Install date"
        hint={mode === "replace" ? undefined : "Logging past work? Pick the date it was done."}
        error={errors.installed_on}
      >
        {(d) => (
          <Input
            id="installed_on"
            {...fieldProps("installed_on")}
            aria-describedby={d}
            type="date"
            value={installedOn}
            onChange={(e) => setInstalledOn(e.target.value)}
            max={today}
            required
          />
        )}
      </FormField>

      <FormField
        id="odometer"
        label="Install odometer (km)"
        optional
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
            />
            {odometerHint && (
              <p
                id="odometer-delta"
                className={
                  regression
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

      <FormField
        id="cost"
        label="Cost (CAD)"
        optional
        hint="Counted in Expenses. Enter labour on the maintenance entry and parts on the part."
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
              defaultValue={source?.costCad != null ? source.costCad.toFixed(2) : ""}
              inputMode="decimal"
              autoComplete="off"
              className="pl-7"
            />
          </div>
        )}
      </FormField>

      <FormField id="vendor" label="Vendor" optional error={errors.vendor}>
        {(d) => (
          <Input
            id="vendor"
            {...fieldProps("vendor")}
            aria-describedby={d}
            defaultValue={source?.vendor ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField
        id="maintenance_entry_id"
        label="Link to a maintenance entry"
        optional
        error={errors.maintenance_entry_id}
      >
        {(d) => (
          <select
            id="maintenance_entry_id"
            {...fieldProps("maintenance_entry_id")}
            aria-describedby={d}
            defaultValue={source?.maintenanceEntryId ?? ""}
            className={cn(fieldClass, "min-h-11")}
          >
            <option value="">Not linked</option>
            {maintenanceOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        )}
      </FormField>

      <FormField id="notes" label="Notes" optional error={errors.notes}>
        {(d) => (
          <textarea
            id="notes"
            {...fieldProps("notes")}
            aria-describedby={d}
            defaultValue={source?.notes ?? ""}
            rows={2}
            maxLength={NOTES_MAX}
            className={cn(fieldClass, "min-h-20")}
          />
        )}
      </FormField>

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : submitLabel}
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
