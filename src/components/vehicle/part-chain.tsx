import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { partCategoryLabel, partLabel, type PartChainNode } from "@/lib/vehicle/parts";

/**
 * Replacement chain as a vertical stepper, oldest to newest (UX §6.4). The part
 * being viewed is highlighted and marked `aria-current`. Lifetimes come from the
 * pure `buildPartChain()`; this component only renders them.
 */
export function PartChain({ nodes }: { nodes: PartChainNode[] }) {
  return (
    <ol className="space-y-0">
      {nodes.map((node, index) => {
        const { part } = node;
        const last = index === nodes.length - 1;
        const lifetime =
          node.lifetimeKm === null
            ? null
            : node.ongoing
              ? `${formatKm(node.lifetimeKm)} so far`
              : `lasted ${formatKm(node.lifetimeKm)}`;
        return (
          <li
            key={part.id}
            aria-current={node.isCurrent ? "step" : undefined}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            <div className="flex flex-col items-center">
              <span
                aria-hidden="true"
                className={
                  node.isCurrent
                    ? "mt-1.5 size-3 shrink-0 rounded-full bg-primary ring-4 ring-primary/20"
                    : "mt-1.5 size-3 shrink-0 rounded-full border-2 border-muted-foreground/50 bg-background"
                }
              />
              {!last && <span aria-hidden="true" className="mt-1 w-px flex-1 bg-border" />}
            </div>
            <div
              className={
                node.isCurrent
                  ? "min-w-0 flex-1 rounded-lg border border-primary/40 bg-primary/5 p-3"
                  : "min-w-0 flex-1 rounded-lg border p-3"
              }
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 font-medium break-words">
                  {node.isCurrent ? (
                    partLabel(part)
                  ) : (
                    <Link
                      href={`/vehicle/parts/${part.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {partLabel(part)}
                    </Link>
                  )}
                </p>
                <span className="shrink-0 text-xs font-medium text-muted-foreground">
                  {node.isCurrent ? "Viewing" : part.status === "replaced" ? "Replaced" : "Installed"}
                </span>
              </div>
              {part.partNumber && (
                <p className="font-mono text-xs break-all text-muted-foreground">{part.partNumber}</p>
              )}
              <p className="mt-1 text-sm text-muted-foreground tabular-nums">
                Installed {formatCalendarDate(part.installedOn)}
                {part.installedOdometerKm !== null ? ` · ${formatKm(part.installedOdometerKm)}` : ""}
              </p>
              {part.status === "replaced" && part.replacedOn && (
                <p className="text-sm text-muted-foreground tabular-nums">
                  Replaced {formatCalendarDate(part.replacedOn)}
                </p>
              )}
              {lifetime && <p className="mt-0.5 text-sm font-medium tabular-nums">{lifetime}</p>}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {partCategoryLabel(part.category)}
                {part.costCad ? ` · ${formatCurrency(part.costCad)}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
