import { cn } from "@/lib/utils";
import { issueDtcSummary } from "@/lib/vehicle/issues";
import type { IssueDtc } from "@/lib/vehicle/types";

/** Read-only DTC mini-chips for list rows: up to 3 codes plus "+2" (UX §6.6). */
export function DtcMiniChips({ dtcs, className }: { dtcs: readonly IssueDtc[]; className?: string }) {
  const { shown, more } = issueDtcSummary(dtcs);
  if (shown.length === 0) return null;
  return (
    <ul className={cn("flex flex-wrap gap-1.5", className)} aria-label="Trouble codes">
      {shown.map((code) => (
        <li
          key={code}
          className="rounded-md border bg-muted px-1.5 py-0.5 font-mono text-xs"
        >
          {code}
        </li>
      ))}
      {more > 0 && (
        <li className="rounded-md px-1.5 py-0.5 text-xs text-muted-foreground">+{more}</li>
      )}
    </ul>
  );
}
