"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ListFilter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { countHistoryMatches } from "@/app/(rose)/vehicle/history/actions";
import {
  HISTORY_TYPE_FILTERS,
  activeFilterCount,
  historyHref,
  resultCountText,
  type HistoryFilter,
  type HistoryTypeFilter,
} from "@/lib/vehicle/history";
import { parseKm } from "@/lib/vehicle/validation";
import { chipClass } from "./chip-classes";

const SEARCH_DEBOUNCE_MS = 250;
const COUNT_DEBOUNCE_MS = 250;

interface HistoryControlsProps {
  vehicleId: string;
  /** The filter parsed from the URL (the single source of truth). */
  filter: HistoryFilter;
  /** `max` for the date inputs: today in America/Toronto, passed from the server. */
  today: string;
}

interface Draft {
  types: HistoryTypeFilter[];
  from: string;
  to: string;
  minKm: string;
  maxKm: string;
}

function draftFrom(filter: HistoryFilter): Draft {
  return {
    types: filter.types,
    from: filter.from ?? "",
    to: filter.to ?? "",
    minKm: filter.minKm === null ? "" : String(filter.minKm),
    maxKm: filter.maxKm === null ? "" : String(filter.maxKm),
  };
}

function optionalKm(text: string): number | null {
  if (text.trim() === "") return null;
  const parsed = parseKm(text);
  return parsed.ok ? parsed.value : null;
}

/** The draft as a filter (search text kept as-is); the server swaps reversed ranges. */
function filterFromDraft(draft: Draft, q: string): HistoryFilter {
  return {
    q,
    types: draft.types,
    from: draft.from || null,
    to: draft.to || null,
    minKm: optionalKm(draft.minKm),
    maxKm: optionalKm(draft.maxKm),
  };
}

/**
 * Search field + Filters sheet for History (UX §7, FR-25). The URL is the
 * state: typing (debounced 250 ms) and "Show N results" navigate with
 * `router.replace`/`push`; the page re-renders from the query string. The
 * sheet shows a live result count and "Clear all"; active filters appear as
 * removable chips rendered by the page.
 */
export function HistoryControls({ vehicleId, filter, today }: HistoryControlsProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- search -------------------------------------------------------------
  const [text, setText] = useState(filter.q);
  const [focused, setFocused] = useState(false);
  const [seenQ, setSeenQ] = useState(filter.q);
  // The URL changed from outside (e.g. a chip was removed): show it, unless the
  // user is typing (their own debounced navigation must not overwrite the field).
  if (filter.q !== seenQ) {
    setSeenQ(filter.q);
    if (!focused) setText(filter.q);
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  function applySearch(value: string) {
    startTransition(() => {
      router.replace(historyHref({ ...filter, q: value.trim() }), { scroll: false });
    });
  }

  function onSearchChange(value: string) {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => applySearch(value), SEARCH_DEBOUNCE_MS);
  }

  function clearSearch() {
    if (timer.current) clearTimeout(timer.current);
    setText("");
    applySearch("");
  }

  // --- filter sheet ---------------------------------------------------------
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(filter));
  const [count, setCount] = useState<{ qs: string; value: number } | null>(null);

  const draftFilter = filterFromDraft(draft, filter.q);
  const draftHref = historyHref(draftFilter);
  const draftQuery = draftHref.includes("?") ? draftHref.slice(draftHref.indexOf("?") + 1) : "";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const handle = setTimeout(() => {
      countHistoryMatches(vehicleId, draftQuery)
        .then((result) => {
          if (!cancelled && "count" in result) setCount({ qs: draftQuery, value: result.count });
        })
        .catch(() => {
          /* the count is a nicety; the button still applies the filters */
        });
    }, COUNT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [open, draftQuery, vehicleId]);

  const liveCount = count && count.qs === draftQuery ? count.value : null;

  function openSheet() {
    setDraft(draftFrom(filter));
    setOpen(true);
  }

  function toggleType(type: HistoryTypeFilter) {
    setDraft((d) => ({
      ...d,
      types: d.types.includes(type) ? d.types.filter((t) => t !== type) : [...d.types, type],
    }));
  }

  function apply() {
    setOpen(false);
    startTransition(() => {
      router.push(draftHref, { scroll: false });
    });
  }

  const badge = activeFilterCount(filter);

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={text}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-label="Search history"
            placeholder="Search history"
            autoComplete="off"
            maxLength={200}
            enterKeyHint="search"
            className="pr-11 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {text !== "" && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="touch"
          aria-haspopup="dialog"
          onClick={openSheet}
          className="shrink-0"
        >
          <ListFilter aria-hidden="true" />
          Filters
          {badge > 0 && (
            <span
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground"
              aria-label={`${badge} active`}
            >
              {badge}
            </span>
          )}
        </Button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Everything you pick must match.</SheetDescription>

          <div className="mt-3 space-y-5">
            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">Record type</legend>
              <div className="flex flex-wrap gap-2">
                {HISTORY_TYPE_FILTERS.map((type) => {
                  const checked = draft.types.includes(type.value);
                  return (
                    <label key={type.value} className="relative block">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleType(type.value)}
                        className="peer sr-only"
                      />
                      <span className={chipClass}>
                        {checked && <Check className="size-4 shrink-0" aria-hidden="true" />}
                        {type.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">Date</legend>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="history-from" className="text-xs text-muted-foreground">
                    From
                  </label>
                  <Input
                    id="history-from"
                    type="date"
                    value={draft.from}
                    max={today}
                    onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="history-to" className="text-xs text-muted-foreground">
                    To
                  </label>
                  <Input
                    id="history-to"
                    type="date"
                    value={draft.to}
                    max={today}
                    onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
                  />
                </div>
              </div>
            </fieldset>

            <fieldset className="min-w-0 space-y-2">
              <legend className="text-sm font-medium">Odometer (km)</legend>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="history-min" className="text-xs text-muted-foreground">
                    Min
                  </label>
                  <Input
                    id="history-min"
                    value={draft.minKm}
                    onChange={(e) => setDraft((d) => ({ ...d, minKm: e.target.value }))}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="history-max" className="text-xs text-muted-foreground">
                    Max
                  </label>
                  <Input
                    id="history-max"
                    value={draft.maxKm}
                    onChange={(e) => setDraft((d) => ({ ...d, maxKm: e.target.value }))}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </div>
              </div>
            </fieldset>
          </div>

          <p role="status" aria-live="polite" className="mt-4 text-sm text-muted-foreground">
            {liveCount === null ? "Counting…" : resultCountText(liveCount)}
          </p>

          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="touch"
              onClick={() =>
                setDraft({ types: [], from: "", to: "", minKm: "", maxKm: "" })
              }
            >
              Clear all
            </Button>
            <Button type="button" size="touch" className="flex-1" onClick={apply}>
              {liveCount === null ? "Show results" : `Show ${resultCountText(liveCount)}`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
