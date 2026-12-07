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
import { addTreadReading } from "@/app/(rose)/vehicle/tires/actions";
import type { FieldErrors } from "@/lib/vehicle/types";
import { FormField } from "./form-field";

interface TreadReadingSheetProps {
  tireSetId: string;
  tireSetLabel: string;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  triggerVariant?: "default" | "outline";
}

/** Add a tread reading (mm to 0.1, date) to a set (FR-10). */
export function TreadReadingSheet({
  tireSetId,
  tireSetLabel,
  today,
  triggerVariant = "outline",
}: TreadReadingSheetProps) {
  const depthRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setErrors({});
    setFormError(null);
    setLoading(true);

    const formData = new FormData(e.currentTarget);
    formData.set("tire_set_id", tireSetId);

    try {
      const result = await addTreadReading(formData);
      if ("success" in result) {
        setOpen(false);
        setStatus("Tread reading saved.");
      } else if ("error" in result) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
      }
    } catch {
      setFormError("Couldn't save — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size="touch"
        aria-haspopup="dialog"
        onClick={() => {
          setErrors({});
          setFormError(null);
          setStatus(null);
          setOpen(true);
        }}
      >
        Add tread reading
        <span className="sr-only"> for {tireSetLabel}</span>
      </Button>
      {status && (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      )}

      <Sheet open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <SheetContent initialFocus={depthRef}>
          <SheetTitle>Add tread reading</SheetTitle>
          <SheetDescription>{tireSetLabel}</SheetDescription>

          <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4" aria-busy={loading}>
            {formError && (
              <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                {formError}
              </div>
            )}

            <FormField
              id={`tread-depth-${tireSetId}`}
              label="Tread depth (mm)"
              hint="0 to 30 mm, in steps of 0.1"
              error={errors.depth_mm}
            >
              {(d) => (
                <Input
                  ref={depthRef}
                  id={`tread-depth-${tireSetId}`}
                  name="depth_mm"
                  aria-invalid={errors.depth_mm ? true : undefined}
                  aria-describedby={d}
                  inputMode="decimal"
                  autoComplete="off"
                  required
                />
              )}
            </FormField>

            <FormField id={`tread-date-${tireSetId}`} label="Date" error={errors.measured_on}>
              {(d) => (
                <Input
                  id={`tread-date-${tireSetId}`}
                  name="measured_on"
                  aria-invalid={errors.measured_on ? true : undefined}
                  aria-describedby={d}
                  type="date"
                  defaultValue={today}
                  max={today}
                  required
                />
              )}
            </FormField>

            <Button type="submit" size="touch" className="w-full" disabled={loading}>
              {loading ? "Saving…" : "Save reading"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
