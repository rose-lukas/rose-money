"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createTireSet, updateTireSet } from "@/app/(rose)/vehicle/tires/actions";
import { TIRE_SEASONS, TIRE_SEASON_LABELS } from "@/lib/vehicle/tires";
import type { FieldErrors, TireSeason, TireSet } from "@/lib/vehicle/types";
import { TEXT_MAX } from "@/lib/vehicle/validation";
import { chipClass } from "./chip-classes";
import { FormField } from "./form-field";

interface TireSetFormProps {
  vehicleId: string;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Present when editing. */
  set?: TireSet;
  returnHref: string;
  /** Rendered inside the form, above the sticky footer (e.g. the archive button). */
  children?: React.ReactNode;
}

export function TireSetForm({ vehicleId, today, set, returnHref, children }: TireSetFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [season, setSeason] = useState<TireSeason | "">(set?.season ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (Object.keys(errors).length === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [errors]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading || !formRef.current) return;
    setErrors({});
    setFormError(null);
    setLoading(true);

    const formData = new FormData(formRef.current);
    try {
      const result = set ? await updateTireSet(formData) : await createTireSet(formData);
      if ("success" in result) {
        router.push(`${returnHref}?notice=${set ? "set-saved" : "set-added"}`);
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
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={loading}>
      <input type="hidden" name="vehicle_id" value={vehicleId} />
      {set && <input type="hidden" name="set_id" value={set.id} />}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <fieldset
        aria-describedby={errors.season ? "season-error" : undefined}
        className="min-w-0 space-y-2"
      >
        <legend className="text-sm font-medium">Season</legend>
        <div className="grid grid-cols-3 gap-2">
          {TIRE_SEASONS.map((value) => (
            <label key={value} className="relative block min-w-0">
              <input
                type="radio"
                name="season"
                value={value}
                checked={season === value}
                onChange={() => setSeason(value)}
                className="peer sr-only"
              />
              <span className={chipClass}>
                {season === value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 break-words">{TIRE_SEASON_LABELS[value]}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.season && (
          <p id="season-error" className="text-sm text-destructive">
            {errors.season}
          </p>
        )}
      </fieldset>

      <FormField id="brand" label="Brand" error={errors.brand}>
        {(d) => (
          <Input
            id="brand"
            {...fieldProps("brand")}
            aria-describedby={d}
            defaultValue={set?.brand ?? ""}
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
            defaultValue={set?.model ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
          />
        )}
      </FormField>

      <FormField id="size" label="Size" hint="For example 235/60R18" error={errors.size}>
        {(d) => (
          <Input
            id="size"
            {...fieldProps("size")}
            aria-describedby={d}
            defaultValue={set?.size ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
            autoCapitalize="characters"
            required
          />
        )}
      </FormField>

      <FormField id="purchased_on" label="Purchase date" optional error={errors.purchased_on}>
        {(d) => (
          <Input
            id="purchased_on"
            {...fieldProps("purchased_on")}
            aria-describedby={d}
            type="date"
            defaultValue={set?.purchasedOn ?? ""}
            max={today}
          />
        )}
      </FormField>

      {children}

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={returnHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : set ? "Save changes" : "Add tire set"}
        </Button>
      </div>
    </form>
  );
}
