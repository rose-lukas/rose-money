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
import { createIssue, updateIssue } from "@/app/(rose)/vehicle/issues/actions";
import { formatKm } from "@/lib/vehicle/format";
import { evaluateEntryOdometer } from "@/lib/vehicle/odometer";
import type { FieldErrors, Issue, IssueDtc } from "@/lib/vehicle/types";
import { NOTES_MAX, TEXT_MAX, addDtcCodes, parseKm } from "@/lib/vehicle/validation";
import { chipClass, fieldClass } from "./chip-classes";
import { DeleteIssueButton } from "./issue-actions";
import { DtcInput } from "./dtc-input";
import { FormField } from "./form-field";

interface IssueFormProps {
  vehicleId: string;
  /** The vehicle's current odometer: prefill for a new issue and the regression baseline. */
  currentKm: number;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Present when editing. */
  issue?: Issue;
  /** Where Cancel goes. */
  cancelHref: string;
}

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "diagnosing", label: "Diagnosing" },
] as const;

/**
 * Issue form (UX §6.6, FR-21/22): title, symptoms, date noticed, odometer
 * (optional, prefilled), status chips (Open / Diagnosing; resolving has its own
 * flow), the DTC chip input and the troubleshooting notes. A lower odometer
 * gets the same confirm as every other record (AD-4).
 */
export function IssueForm({ vehicleId, currentKm, today, issue, cancelHref }: IssueFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const odometerRef = useRef<HTMLInputElement>(null);
  const fixRef = useRef<HTMLButtonElement>(null);
  const isEdit = Boolean(issue);
  const resolved = issue?.status === "resolved";

  const [status, setStatus] = useState<"open" | "diagnosing">(
    issue?.status === "diagnosing" ? "diagnosing" : "open"
  );
  const [odometer, setOdometer] = useState(
    issue ? String(issue.odometerKm ?? "") : String(currentKm)
  );
  const [noticedOn, setNoticedOn] = useState(issue?.noticedOn ?? today);
  const [dtcs, setDtcs] = useState<IssueDtc[]>(issue?.dtcs ?? []);
  const [dtcDraft, setDtcDraft] = useState("");
  const [dtcMessage, setDtcMessage] = useState<string | null>(null);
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
  const decision =
    odometerKm === null ? null : evaluateEntryOdometer(currentKm, odometerKm, noticedOn, today);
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

    // A code typed but not yet added is committed first, so it isn't lost on save.
    let finalDtcs = dtcs;
    if (dtcDraft.trim() !== "") {
      const result = addDtcCodes(dtcs, dtcDraft);
      if (result.error && result.added.length === 0) {
        setDtcMessage(result.error);
        setErrors({ dtcs: result.error });
        return;
      }
      finalDtcs = result.dtcs;
      setDtcs(result.dtcs);
      setDtcDraft("");
    }

    setLoading(true);
    const formData = new FormData(formRef.current);
    formData.set("dtcs", JSON.stringify(finalDtcs));
    if (confirmRegression) formData.set("confirm_regression", "1");

    try {
      const result = issue ? await updateIssue(formData) : await createIssue(formData);

      if ("success" in result) {
        setConfirmKm(null);
        router.push(`/vehicle/issues/${result.issueId}?notice=${isEdit ? "saved" : "reported"}`);
        return; // keep the button disabled while navigating
      }
      if ("needsConfirm" in result) {
        setConfirmKm(result.currentKm);
      } else {
        setConfirmKm(null);
        setErrors(result.fieldErrors ?? {});
        setFormError(result.error);
        if (result.fieldErrors?.dtcs) setDtcMessage(result.fieldErrors.dtcs);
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
      {issue && <input type="hidden" name="issue_id" value={issue.id} />}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <FormField id="title" label="Title" error={errors.title}>
        {(d) => (
          <Input
            id="title"
            {...fieldProps("title")}
            aria-describedby={d}
            defaultValue={issue?.title ?? ""}
            maxLength={TEXT_MAX}
            autoComplete="off"
            required
          />
        )}
      </FormField>

      <FormField id="symptoms" label="Symptoms" optional error={errors.symptoms}>
        {(d) => (
          <textarea
            id="symptoms"
            {...fieldProps("symptoms")}
            aria-describedby={d}
            defaultValue={issue?.symptoms ?? ""}
            rows={3}
            maxLength={NOTES_MAX}
            className={cn(fieldClass, "min-h-24")}
          />
        )}
      </FormField>

      <FormField
        id="noticed_on"
        label="Date noticed"
        hint="Noticed it a while ago? Pick the date you first saw it."
        error={errors.noticed_on}
      >
        {(d) => (
          <Input
            id="noticed_on"
            {...fieldProps("noticed_on")}
            aria-describedby={d}
            type="date"
            value={noticedOn}
            onChange={(e) => setNoticedOn(e.target.value)}
            max={today}
            required
          />
        )}
      </FormField>

      <FormField
        id="odometer"
        label="Odometer (km)"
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
              aria-describedby={[d, odometerHint ? "odometer-delta" : null].filter(Boolean).join(" ") || undefined}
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

      {resolved ? (
        <p className="text-sm text-muted-foreground">
          This issue is resolved. Re-open it from its page to change the status.
        </p>
      ) : (
        <fieldset className="min-w-0 space-y-2">
          <legend className="text-sm font-medium">Status</legend>
          <div className="grid grid-cols-2 gap-2">
            {STATUS_OPTIONS.map((option) => (
              <label key={option.value} className="relative block">
                <input
                  type="radio"
                  name="status"
                  value={option.value}
                  checked={status === option.value}
                  onChange={() => setStatus(option.value)}
                  className="peer sr-only"
                />
                <span className={chipClass}>
                  {status === option.value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  {option.label}
                </span>
              </label>
            ))}
          </div>
          {errors.status && <p className="text-sm text-destructive">{errors.status}</p>}
        </fieldset>
      )}

      <div className="space-y-1.5">
        <label htmlFor="dtc" className="text-sm font-medium">
          Trouble codes<span className="font-normal text-muted-foreground"> (optional)</span>
        </label>
        <DtcInput
          dtcs={dtcs}
          onDtcsChange={setDtcs}
          draft={dtcDraft}
          onDraftChange={setDtcDraft}
          message={dtcMessage}
          onMessageChange={setDtcMessage}
        />
        {errors.dtcs && !dtcMessage && <p className="text-sm text-destructive">{errors.dtcs}</p>}
      </div>

      <FormField id="notes" label="Troubleshooting notes" optional error={errors.notes}>
        {(d) => (
          <textarea
            id="notes"
            {...fieldProps("notes")}
            aria-describedby={d}
            defaultValue={issue?.troubleshootingNotes ?? ""}
            rows={4}
            maxLength={NOTES_MAX}
            className={cn(fieldClass, "min-h-28")}
          />
        )}
      </FormField>

      {issue && (
        <div className="border-t pt-4">
          <DeleteIssueButton issue={issue} />
        </div>
      )}

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : isEdit ? "Save changes" : "Save issue"}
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
