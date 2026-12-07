import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ResolveIssueForm } from "@/components/vehicle/resolve-issue-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getIssueById,
  getMaintenanceById,
  getVehicleById,
  listFixOptions,
} from "@/lib/vehicle/db/queries";
import { fixChoiceValue } from "@/lib/vehicle/issues";
import { parseSavedIds } from "@/lib/vehicle/multi-service";

export default async function ResolveIssuePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const issue = await getIssueById(id);
  if (!issue) notFound();
  const vehicle = await getVehicleById(issue.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  // "＋ Log the repair" returns here with ?saved=<entry id>[,<id>…]; preselect the
  // first (the row that carries the cost) when it really is an entry of this
  // issue's vehicle.
  const savedId = parseSavedIds(saved)[0] ?? null; // uuid-checked
  const justLogged = savedId ? await getMaintenanceById(savedId) : null;
  const preselected = justLogged && justLogged.vehicleId === issue.vehicleId ? justLogged : null;

  const options = await listFixOptions(issue.vehicleId, {
    maintenanceId: preselected?.id ?? issue.resolvedByMaintenanceId,
    partId: issue.resolvedByPartId,
  });

  const defaultFix = preselected
    ? fixChoiceValue("maintenance", preselected.id)
    : issue.resolvedByMaintenanceId
      ? fixChoiceValue("maintenance", issue.resolvedByMaintenanceId)
      : issue.resolvedByPartId
        ? fixChoiceValue("part", issue.resolvedByPartId)
        : "";

  const today = getTodayToronto();
  const isEdit = issue.status === "resolved";

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={`/vehicle/issues/${issue.id}`}
          aria-label="Back to issue"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">
            {isEdit ? "Edit resolution" : "Resolve issue"}
          </h1>
          <p className="truncate text-sm text-muted-foreground">{issue.title}</p>
        </div>
      </div>
      <ResolveIssueForm
        issueId={issue.id}
        noticedOn={issue.noticedOn}
        today={today}
        defaultResolution={issue.resolution ?? ""}
        defaultResolvedOn={issue.resolvedOn ?? today}
        defaultFix={defaultFix}
        options={options}
        justLogged={Boolean(preselected)}
        isEdit={isEdit}
      />
    </div>
  );
}
