"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createVehicle, updateVehicle } from "@/app/(rose)/vehicle/actions";
import type { FieldErrors, Vehicle } from "@/lib/vehicle/types";
import { PLATE_MAX, VIN_MAX } from "@/lib/vehicle/validation";

interface VehicleFormProps {
  /** Present when editing; absent when adding. */
  vehicle?: Vehicle;
  /** Where Cancel goes and where a successful edit returns to. */
  returnHref: string;
}

function Field({
  id,
  label,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: (describedBy: string | undefined) => React.ReactNode;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {children(describedBy)}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function VehicleForm({ vehicle, returnHref }: VehicleFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const isEdit = Boolean(vehicle);

  // Move focus to the first invalid field after a failed submit.
  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setErrors({});
    setFormError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    try {
      const result = vehicle
        ? await updateVehicle(formData)
        : await createVehicle(formData);

      if ("success" in result) {
        router.push(isEdit ? returnHref : "/vehicle");
        return; // keep the button disabled while navigating
      }
      if ("error" in result) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
      }
    } catch {
      setFormError("Couldn't save — check your connection and try again.");
    }
    setLoading(false);
  }

  const fieldProps = (name: string) => ({
    name,
    "aria-invalid": errors[name] ? (true as const) : undefined,
  });

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={loading}>
      {vehicle && <input type="hidden" name="vehicle_id" value={vehicle.id} />}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <Field id="make" label="Make" error={errors.make}>
        {(d) => (
          <Input
            id="make"
            {...fieldProps("make")}
            aria-describedby={d}
            defaultValue={vehicle?.make}
            autoComplete="off"
            required
          />
        )}
      </Field>

      <Field id="model" label="Model" error={errors.model}>
        {(d) => (
          <Input
            id="model"
            {...fieldProps("model")}
            aria-describedby={d}
            defaultValue={vehicle?.model}
            autoComplete="off"
            required
          />
        )}
      </Field>

      <Field id="year" label="Year" error={errors.year}>
        {(d) => (
          <Input
            id="year"
            {...fieldProps("year")}
            aria-describedby={d}
            defaultValue={vehicle?.year}
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            required
          />
        )}
      </Field>

      {!isEdit && (
        <Field
          id="odometer"
          label="Starting odometer (km)"
          hint="What the odometer reads today."
          error={errors.odometer}
        >
          {(d) => (
            <Input
              id="odometer"
              {...fieldProps("odometer")}
              aria-describedby={d}
              inputMode="numeric"
              autoComplete="off"
              required
            />
          )}
        </Field>
      )}

      <Field id="plate" label="Plate" optional error={errors.plate}>
        {(d) => (
          <Input
            id="plate"
            {...fieldProps("plate")}
            aria-describedby={d}
            defaultValue={vehicle?.plate ?? ""}
            maxLength={PLATE_MAX}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </Field>

      <Field id="vin" label="VIN" optional hint="17 characters, letters and digits." error={errors.vin}>
        {(d) => (
          <Input
            id="vin"
            {...fieldProps("vin")}
            aria-describedby={d}
            defaultValue={vehicle?.vin ?? ""}
            maxLength={VIN_MAX}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="font-mono uppercase"
          />
        )}
      </Field>

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link
          href={returnHref}
          className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}
        >
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : isEdit ? "Save changes" : "Add vehicle"}
        </Button>
      </div>
    </form>
  );
}
