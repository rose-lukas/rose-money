"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { createExpense, updateExpense } from "@/app/(rose)/vehicle/expenses/actions";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS, yearOf } from "@/lib/vehicle/spend";
import type { ExpenseCategory, FieldErrors, StandaloneExpense } from "@/lib/vehicle/types";
import { NOTES_MAX, TEXT_MAX } from "@/lib/vehicle/validation";
import { chipClass, fieldClass } from "./chip-classes";
import { DeleteExpenseButton } from "./delete-expense-button";
import { FormField } from "./form-field";

interface ExpenseFormProps {
  vehicleId: string;
  /** Today in America/Toronto (`YYYY-MM-DD`), passed from the server (AD-1). */
  today: string;
  /** Present when editing. */
  expense?: StandaloneExpense;
  /** Where Cancel goes. */
  cancelHref: string;
}

export function ExpenseForm({ vehicleId, today, expense, cancelHref }: ExpenseFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "tools");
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
      const result = expense ? await updateExpense(formData) : await createExpense(formData);
      if ("success" in result) {
        router.push(
          `/vehicle/expenses?year=${yearOf(result.spentOn)}&notice=${expense ? "expense-saved" : "expense-added"}`
        );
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
      {expense && <input type="hidden" name="expense_id" value={expense.id} />}

      {formError && (
        <div role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <fieldset
        aria-describedby={
          [errors.category ? "category-error" : null, "category-hint"].filter(Boolean).join(" ")
        }
        className="min-w-0 space-y-2"
      >
        <legend className="text-sm font-medium">Category</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {EXPENSE_CATEGORIES.map((value) => (
            <label key={value} className="relative block min-w-0">
              <input
                type="radio"
                name="category"
                value={value}
                checked={category === value}
                onChange={() => setCategory(value)}
                className="peer sr-only"
              />
              <span className={chipClass}>
                {category === value && <Check className="size-4 shrink-0" aria-hidden="true" />}
                <span className="min-w-0 break-words">{EXPENSE_CATEGORY_LABELS[value]}</span>
              </span>
            </label>
          ))}
        </div>
        <p id="category-hint" className="text-xs text-muted-foreground">
          {category === "maintenance" || category === "parts"
            ? "Costs on Maintenance and Parts are added automatically — use this for purchases not tied to a record."
            : "For purchases not tied to a maintenance entry or a part."}
        </p>
        {errors.category && (
          <p id="category-error" className="text-sm text-destructive">
            {errors.category}
          </p>
        )}
      </fieldset>

      <FormField id="amount" label="Amount (CAD)" error={errors.amount}>
        {(d) => (
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            >
              $
            </span>
            <Input
              id="amount"
              {...fieldProps("amount")}
              aria-describedby={d}
              defaultValue={expense ? expense.amountCad.toFixed(2) : ""}
              inputMode="decimal"
              autoComplete="off"
              className="pl-7"
              required
            />
          </div>
        )}
      </FormField>

      <FormField id="spent_on" label="Date" error={errors.spent_on}>
        {(d) => (
          <Input
            id="spent_on"
            {...fieldProps("spent_on")}
            aria-describedby={d}
            type="date"
            defaultValue={expense?.spentOn ?? today}
            max={today}
            required
          />
        )}
      </FormField>

      <FormField id="vendor" label="Vendor" optional error={errors.vendor}>
        {(d) => (
          <Input
            id="vendor"
            {...fieldProps("vendor")}
            aria-describedby={d}
            defaultValue={expense?.vendor ?? ""}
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
            defaultValue={expense?.notes ?? ""}
            rows={2}
            maxLength={NOTES_MAX}
            className={cn(fieldClass, "min-h-20")}
          />
        )}
      </FormField>

      {expense && (
        <div className="border-t pt-4">
          <DeleteExpenseButton expense={expense} returnHref="/vehicle/expenses" />
        </div>
      )}

      <div className="safe-bottom sticky bottom-0 -mx-4 flex gap-2 border-t bg-background/90 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
        <Link href={cancelHref} className={cn(buttonVariants({ variant: "ghost", size: "touch" }))}>
          Cancel
        </Link>
        <Button type="submit" size="touch" className="flex-1 sm:flex-none" disabled={loading}>
          {loading ? "Saving…" : expense ? "Save changes" : "Save expense"}
        </Button>
      </div>
    </form>
  );
}
