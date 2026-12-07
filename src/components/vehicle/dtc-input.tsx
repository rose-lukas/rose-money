"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { addDtcCodes, TEXT_MAX } from "@/lib/vehicle/validation";
import type { IssueDtc } from "@/lib/vehicle/types";

interface DtcInputProps {
  dtcs: IssueDtc[];
  onDtcsChange: (next: IssueDtc[]) => void;
  /** What is typed in the field but not yet committed (the form commits it on save). */
  draft: string;
  onDraftChange: (next: string) => void;
  /** Inline message (invalid / duplicate), owned by the form so a failed save can set it. */
  message: string | null;
  onMessageChange: (next: string | null) => void;
}

/**
 * DTC chip input (UX-DR7, UX §6.6): one text field with an Add button; Enter,
 * comma or space commits. Uppercases while typing, shows the format message for
 * an invalid code and "P0301 already added." for a duplicate, and adds nothing
 * for those. Chips are removable (44 px ✕, `aria-label="Remove P0301"`); tapping
 * a chip opens a one-line sheet for its optional description.
 */
export function DtcInput({
  dtcs,
  onDtcsChange,
  draft,
  onDraftChange,
  message,
  onMessageChange,
}: DtcInputProps) {
  const [announcement, setAnnouncement] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [descriptionDraft, setDescriptionDraft] = useState("");

  function commit(raw: string) {
    if (raw.trim() === "") {
      onMessageChange(null);
      onDraftChange("");
      return;
    }
    const result = addDtcCodes(dtcs, raw);
    onDtcsChange(result.dtcs);
    onMessageChange(result.error);
    if (result.added.length > 0) setAnnouncement(`${result.added.join(", ")} added`);
    // Only codes that were rejected as invalid stay in the field, so they can be fixed.
    const kept = new Set(result.dtcs.map((d) => d.code));
    const rejected = raw
      .toUpperCase()
      .split(/[\s,;]+/)
      .filter((token) => token !== "" && !kept.has(token));
    onDraftChange(rejected.join(" "));
  }

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value.toUpperCase();
    // A trailing comma / space / semicolon commits what came before it.
    if (/[,;\s]$/.test(value) && value.trim() !== "") {
      commit(value);
      return;
    }
    onDraftChange(value);
    if (message) onMessageChange(null);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault(); // never submits the surrounding form
      commit(draft);
    }
  }

  function remove(code: string) {
    onDtcsChange(dtcs.filter((d) => d.code !== code));
    setAnnouncement(`${code} removed`);
  }

  function openDescription(dtc: IssueDtc) {
    setDescriptionDraft(dtc.description ?? "");
    setEditing(dtc.code);
  }

  function saveDescription() {
    if (editing === null) return;
    const description = descriptionDraft.trim();
    onDtcsChange(
      dtcs.map((d) => (d.code === editing ? { ...d, description: description || null } : d))
    );
    setEditing(null);
  }

  const messageId = "dtc-message";

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id="dtc"
          value={draft}
          onChange={onChange}
          onKeyDown={onKeyDown}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={60}
          placeholder="P0301"
          aria-label="Trouble code"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          className="min-w-0 flex-1 font-mono uppercase"
        />
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={() => commit(draft)}
          disabled={draft.trim() === ""}
        >
          Add
        </Button>
      </div>

      {message && (
        <p id={messageId} className="text-sm text-destructive">
          {message}
        </p>
      )}

      {dtcs.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Trouble codes on this issue">
          {dtcs.map((dtc) => (
            <li key={dtc.code} className="min-w-0 max-w-full">
              <div className="flex items-stretch rounded-lg border bg-muted">
                <button
                  type="button"
                  onClick={() => openDescription(dtc)}
                  aria-label={`${dtc.code}${dtc.description ? `: ${dtc.description}` : ""}. Edit description`}
                  className="flex min-h-11 min-w-0 flex-col justify-center rounded-l-lg px-3 py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="font-mono text-sm font-medium">{dtc.code}</span>
                  {dtc.description && (
                    <span className="max-w-48 truncate text-xs text-muted-foreground">
                      {dtc.description}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => remove(dtc.code)}
                  aria-label={`Remove ${dtc.code}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <Sheet open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        <SheetContent>
          <SheetTitle>{editing} description</SheetTitle>
          <SheetDescription>Optional, e.g. “Cylinder 1 misfire”.</SheetDescription>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              saveDescription();
            }}
          >
            <Input
              value={descriptionDraft}
              onChange={(e) => setDescriptionDraft(e.target.value)}
              maxLength={TEXT_MAX}
              aria-label={`Description for ${editing ?? "code"}`}
              autoComplete="off"
            />
            <Button type="submit" size="touch" className="w-full">
              Save description
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}
