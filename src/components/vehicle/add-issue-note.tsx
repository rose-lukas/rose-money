"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { addIssueNote } from "@/app/(rose)/vehicle/issues/actions";
import { NOTES_MAX } from "@/lib/vehicle/validation";
import { fieldClass } from "./chip-classes";

/**
 * "Add note" (UX §6.6): a sheet with one textarea; saving appends a dated line
 * to the issue's troubleshooting notes, so several days of notes stay ordered.
 */
export function AddIssueNote({ issueId }: { issueId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("issue_id", issueId);
      formData.set("note", note);
      const result = await addIssueNote(formData);
      if ("success" in result) {
        setNote("");
        setOpen(false);
        router.refresh();
      } else if ("error" in result) {
        setError(result.error);
      }
    } catch {
      setError("Couldn't save the note — check your connection and try again.");
    }
    setLoading(false);
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-haspopup="dialog"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <Plus aria-hidden="true" />
        Add note
      </Button>

      <Sheet open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <SheetContent>
          <SheetTitle>Add note</SheetTitle>
          <SheetDescription>It is saved with today&apos;s date.</SheetDescription>
          <form onSubmit={save} className="mt-3 space-y-3" aria-busy={loading}>
            <label htmlFor="issue-note" className="sr-only">
              Note
            </label>
            <textarea
              id="issue-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              maxLength={NOTES_MAX}
              className={fieldClass}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "issue-note-error" : undefined}
              autoFocus
            />
            {error && (
              <p id="issue-note-error" role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="touch" className="w-full" disabled={loading}>
              {loading ? "Saving…" : "Save note"}
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </>
  );
}
