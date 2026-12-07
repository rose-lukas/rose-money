"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { resolveIssue } from "@/app/(rose)/vehicle/issues/actions";
import { fixChoiceValue } from "@/lib/vehicle/issues";
import type { FieldErrors } from "@/lib/vehicle/types";
import { NOTES_MAX } from "@/lib/vehicle/validation";
import { fieldClass } from "./chip-classes";
import { FormField } from "./form-field";

interface ResolveIssueFormProps {
  issueId: string;
  noticedOn: string;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Existing values when editing a resolution; blank/today for a new one. */
  defaultResolution: string;
  defaultResolvedOn: string;
  /** `maintenance:<id>` | `part:<id>` | "" */
  defaultFix: string;
  /** Recent maintenance entries and parts to pick from (never both are saved). */
  options: {
    maintenance: { id: string; label: string }[];
    parts: { id: string; label: string }[];
  };
  /** True when the entry was just logged via "＋ Log the repair" and is preselected. */
  justLogged: boolean;
  isEdit: boolean;
}

/**
 * Resolve flow (UX §6.6, FR-21/23): resolution text and date are required; the
 * linked fix is optional and is either a Maintenance Entry or a Part (one
 * select, so never both). "＋ Log the repair" opens the maintenance form and
 * returns here with the new entry preselected.
 */
export function ResolveIssueForm({
  issueId,
  noticedOn,
  today,
  defaultResolution,
  defaultResolvedOn,
  defaultFix,
  options,
  justLogged,
  isEdit,
}: ResolveIssueFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [fix, setFix] = useState(defaultFix);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const cancelHref = `/vehicle/issues/${issueId}`;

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

    try {
      const result = await resolveIssue(new FormData(formRef.current));
      if ("success" in result) {
        router.push(`/vehicle/issues/${issueId}?notice=resolved`);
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
      <input type="hidden" name="issue_id" value={issueId} />

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <FormField id="resolution" label="Resolution" error={errors.resolution}>
        {(d) => (
          <textarea
            id="resolution"
            {...fieldProps("resolution")}
            aria-describedby={d}
            defaultValue={defaultResolution}
            rows={4}
            maxLength={NOTES_MAX}
            placeholder="What fixed it?"
            className={cn(fieldClass, "min-h-28")}
          />
        )}
      </FormField>

      <FormField id="resolved_on" label="Resolved on" error={errors.resolved_on}>
        {(d) => (
          <Input
            id="resolved_on"
            {...fieldProps("resolved_on")}
            aria-describedby={d}
            type="date"
            defaultValue={defaultResolvedOn}
            min={noticedOn}
            max={today}
            required
          />
        )}
      </FormField>

      <div className="space-y-1.5">
        <FormField
          id="fix"
          label="Linked fix"
          optional
          hint="Link the repair or part that fixed it. One or the other."
          error={errors.fix}
        >
          {(d) => (
            <select
              id="fix"
              {...fieldProps("fix")}
              aria-describedby={d}
              value={fix}
              onChange={(e) => setFix(e.target.value)}
              className={cn(fieldClass, "min-h-11")}
            >
              <option value="">No linked repair</option>
              {options.maintenance.length > 0 && (
                <optgroup label="Maintenance entries">
                  {options.maintenance.map((entry) => (
                    <option key={entry.id} value={fixChoiceValue("maintenance", entry.id)}>
                      {entry.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {options.parts.length > 0 && (
                <optgroup label="Parts">
                  {options.parts.map((part) => (
                    <option key={part.id} value={fixChoiceValue("part", part.id)}>
                      {part.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          )}
        </FormField>
        {justLogged && (
          <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">
            Repair logged. It is selected above.
          </p>
        )}
        <Link
          href={`/vehicle/log/new?service=repair&issue=${issueId}`}
          className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full sm:w-auto")}
        >
          <Plus aria-hidden="true" />
          Log the repair
        </Link>
      </div>

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : isEdit ? "Save resolution" : "Mark resolved"}
        </Button>
      </div>
    </form>
  );
}
