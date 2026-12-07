import Link from "next/link";
import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface OpenIssuesCardProps {
  /** Unresolved (open + diagnosing) issue count; null when issues couldn't be loaded. */
  count: number | null;
  /** Titles of up to two of the newest unresolved issues. */
  titles: readonly string[];
}

/**
 * Dashboard open-issues card (FR-4, UX §4 item 6): "2 open issues" with up to
 * two titles, tapping through to the Active list. Zero shows a muted "No open
 * issues" and is still tappable.
 */
export function OpenIssuesCard({ count, titles }: OpenIssuesCardProps) {
  return (
    <section aria-labelledby="issues-heading" className="rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="issues-heading" className="text-sm font-medium text-muted-foreground">
          Issues
        </h2>
        <Link
          href="/vehicle/issues"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          See issues
        </Link>
      </div>

      {count === null ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Issues aren&apos;t available right now. Try again in a moment.
        </p>
      ) : (
        <Link
          href="/vehicle/issues"
          className="-mx-2 mt-1 block space-y-1.5 rounded-lg p-2 hover:bg-muted/50"
        >
          <span
            className={cn(
              "flex items-center gap-2 text-lg font-semibold",
              count === 0 && "font-normal text-muted-foreground"
            )}
          >
            {count === 0 ? (
              <CircleCheck className="size-5" aria-hidden="true" />
            ) : (
              <CircleAlert className="size-5 text-red-700 dark:text-red-300" aria-hidden="true" />
            )}
            {count === 0 ? "No open issues" : `${count} open ${count === 1 ? "issue" : "issues"}`}
          </span>
          {titles.length > 0 && (
            <span className="block space-y-0.5 text-sm text-muted-foreground">
              {titles.map((title, index) => (
                <span key={`${index}-${title}`} className="block break-words">
                  {title}
                </span>
              ))}
            </span>
          )}
        </Link>
      )}
    </section>
  );
}
