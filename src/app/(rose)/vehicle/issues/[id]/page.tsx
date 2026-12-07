import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Wrench } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AddIssueNote } from "@/components/vehicle/add-issue-note";
import { ReopenIssueButton } from "@/components/vehicle/issue-actions";
import { IssueStatusChip } from "@/components/vehicle/issue-status-chip";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { cn } from "@/lib/utils";
import { serviceLabel } from "@/lib/vehicle/catalog";
import {
  getIssueById,
  getMaintenanceById,
  getPartById,
  getVehicleById,
} from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { partLabel } from "@/lib/vehicle/parts";

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  reported: "Issue reported.",
  saved: "Issue saved.",
  resolved: "Issue resolved.",
  reopened: "Issue re-opened.",
};

export default async function IssueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const issue = await getIssueById(id);
  if (!issue) notFound();

  const vehicle = await getVehicleById(issue.vehicleId);
  if (!vehicle) notFound();

  const [entry, part] = await Promise.all([
    issue.resolvedByMaintenanceId ? getMaintenanceById(issue.resolvedByMaintenanceId) : null,
    issue.resolvedByPartId ? getPartById(issue.resolvedByPartId) : null,
  ]);

  const facts: { label: string; value: string }[] = [
    { label: "Noticed", value: formatCalendarDate(issue.noticedOn) },
    ...(issue.odometerKm !== null ? [{ label: "Odometer", value: formatKm(issue.odometerKm) }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-start gap-1">
        <Link
          href="/vehicle/issues"
          aria-label="Back to issues"
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1 space-y-2 pt-1.5">
          <h1 className="text-xl font-semibold tracking-tight break-words">{issue.title}</h1>
          <IssueStatusChip status={issue.status} />
        </div>
        <Link
          href={`/vehicle/issues/${issue.id}/edit`}
          className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
        >
          Edit
          <span className="sr-only"> issue</span>
        </Link>
      </div>

      {notice && NOTICES[notice] && <SavedNotice>{NOTICES[notice]}</SavedNotice>}

      <section aria-labelledby="issue-facts" className="rounded-xl border bg-card p-4">
        <h2 id="issue-facts" className="sr-only">
          Details
        </h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="contents">
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className="text-right break-words tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {issue.symptoms && (
        <section aria-labelledby="symptoms-heading" className="space-y-1.5">
          <h2 id="symptoms-heading" className="text-sm font-medium text-muted-foreground">
            Symptoms
          </h2>
          <p className="text-sm break-words whitespace-pre-line">{issue.symptoms}</p>
        </section>
      )}

      {issue.dtcs.length > 0 && (
        <section aria-labelledby="dtc-heading" className="space-y-2">
          <h2 id="dtc-heading" className="text-sm font-medium text-muted-foreground">
            Trouble codes
          </h2>
          <ul className="space-y-1.5">
            {issue.dtcs.map((dtc) => (
              <li key={dtc.code} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
                <span className="rounded-md border bg-muted px-2 py-0.5 font-mono font-medium">
                  {dtc.code}
                </span>
                {dtc.description && (
                  <span className="min-w-0 break-words text-muted-foreground">{dtc.description}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="notes-heading" className="space-y-2">
        <h2 id="notes-heading" className="text-sm font-medium text-muted-foreground">
          Troubleshooting notes
        </h2>
        {issue.troubleshootingNotes ? (
          <p className="text-sm break-words whitespace-pre-line">{issue.troubleshootingNotes}</p>
        ) : (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        )}
        <AddIssueNote issueId={issue.id} />
      </section>

      <section aria-labelledby="resolution-heading" className="space-y-3">
        <h2 id="resolution-heading" className="text-sm font-medium text-muted-foreground">
          Resolution
        </h2>
        {issue.status === "resolved" ? (
          <div className="space-y-3 rounded-xl border bg-card p-4">
            <p className="text-sm break-words whitespace-pre-line">{issue.resolution}</p>
            {issue.resolvedOn && (
              <p className="text-sm text-muted-foreground">
                Resolved {formatCalendarDate(issue.resolvedOn)}
              </p>
            )}
            {entry && (
              <Link
                href={`/vehicle/log/${entry.id}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
              >
                <Wrench className="size-4" aria-hidden="true" />
                Fixed by: {serviceLabel(entry.serviceKey)} · {formatCalendarDate(entry.performedOn)}
              </Link>
            )}
            {part && (
              <Link
                href={`/vehicle/parts/${part.id}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm text-primary underline-offset-4 hover:underline"
              >
                <Wrench className="size-4" aria-hidden="true" />
                Fixed by part: {partLabel(part)}
              </Link>
            )}
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/vehicle/issues/${issue.id}/resolve`}
                className={buttonVariants({ variant: "outline", size: "touch" })}
              >
                Edit resolution
              </Link>
              <ReopenIssueButton issueId={issue.id} />
            </div>
          </div>
        ) : (
          <Link
            href={`/vehicle/issues/${issue.id}/resolve`}
            className={cn(buttonVariants({ size: "touch" }), "w-full sm:w-auto")}
          >
            Resolve issue
          </Link>
        )}
      </section>
    </div>
  );
}
