import Link from "next/link";
import { CircleCheck } from "lucide-react";

/**
 * "Resolved issue: <title>" chips on a Maintenance Entry or Part page (FR-23,
 * UX §6.6). Each chip opens the issue. Renders nothing when no issue names this
 * record as its fix.
 */
export function ResolvedIssueChips({ issues }: { issues: readonly { id: string; title: string }[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Issues resolved by this record">
      {issues.map((issue) => (
        <li key={issue.id}>
          <Link
            href={`/vehicle/issues/${issue.id}`}
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-emerald-200 bg-muted px-3 py-2 text-sm text-emerald-800 hover:bg-muted/70 dark:border-emerald-800 dark:text-emerald-300"
          >
            <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">Resolved issue: {issue.title}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
