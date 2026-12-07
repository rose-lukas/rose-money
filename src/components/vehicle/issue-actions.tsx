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
import { deleteIssue, reopenIssue } from "@/app/(rose)/vehicle/issues/actions";
import type { Issue } from "@/lib/vehicle/types";

/** Destructive action behind a confirm `alertdialog` that names the issue (UX §9, §10). */
export function DeleteIssueButton({ issue }: { issue: Pick<Issue, "id" | "vehicleId" | "title" | "dtcs"> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  async function confirm() {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("issue_id", issue.id);
      formData.set("vehicle_id", issue.vehicleId);
      const result = await deleteIssue(formData);
      if ("success" in result) {
        router.push("/vehicle/issues?notice=deleted");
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
        Delete issue
      </Button>

      <AlertDialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <AlertDialogContent initialFocus={cancelRef}>
          <AlertDialogTitle>Delete this issue?</AlertDialogTitle>
          <AlertDialogDescription>
            “{issue.title}”
            {issue.dtcs.length > 0 ? `, its ${issue.dtcs.length === 1 ? "trouble code" : "trouble codes"},` : ""}{" "}
            and its notes will be removed. A repair or part it was linked to stays. The vehicle&apos;s
            odometer stays as it is.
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
              {loading ? "Deleting…" : "Delete issue"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Re-opens a resolved issue (clears its resolution, date and fix link). */
export function ReopenIssueButton({ issueId }: { issueId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reopen() {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("issue_id", issueId);
      const result = await reopenIssue(formData);
      if ("success" in result) {
        router.push(`/vehicle/issues/${issueId}?notice=reopened`);
        router.refresh();
        return;
      }
      if ("error" in result) setError(result.error);
    } catch {
      setError("Couldn't re-open — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <div className="space-y-1">
      <Button type="button" variant="outline" size="touch" disabled={loading} onClick={reopen}>
        {loading ? "Re-opening…" : "Re-open issue"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
