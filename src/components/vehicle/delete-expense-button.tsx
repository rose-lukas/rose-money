"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteExpense } from "@/app/(rose)/vehicle/expenses/actions";
import { formatCurrency } from "@/lib/format";
import { formatCalendarDate } from "@/lib/vehicle/format";
import { expenseCategoryLabel } from "@/lib/vehicle/spend";
import type { StandaloneExpense } from "@/lib/vehicle/types";

interface DeleteExpenseButtonProps {
  expense: StandaloneExpense;
  /** List to return to after deleting. */
  returnHref: string;
}

/** Destructive action behind a confirm `alertdialog` that names the expense (UX §9, §10). */
export function DeleteExpenseButton({ expense, returnHref }: DeleteExpenseButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const name = `${expenseCategoryLabel(expense.category)} · ${formatCurrency(expense.amountCad)} · ${formatCalendarDate(expense.spentOn)}`;

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("expense_id", expense.id);
      formData.set("vehicle_id", expense.vehicleId);
      const result = await deleteExpense(formData);
      if ("success" in result) {
        router.push(`${returnHref}?notice=expense-deleted`);
        return; // keep the dialog busy while navigating
      }
      if ("error" in result) setError(result.error);
    } catch {
      setError("Couldn't delete — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        size="touch"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Delete expense
      </Button>

      <AlertDialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <AlertDialogContent initialFocus={cancelRef}>
          <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
          <AlertDialogDescription>
            {name} will be removed from your spending totals.
          </AlertDialogDescription>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <Button
              ref={cancelRef}
              type="button"
              variant="outline"
              size="touch"
              disabled={loading}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="touch"
              disabled={loading}
              onClick={confirm}
            >
              {loading ? "Deleting…" : "Delete expense"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
