import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { IssueForm } from "@/components/vehicle/issue-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getIssueById, getVehicleById } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";

export default async function EditIssuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const issue = await getIssueById(id);
  if (!issue) notFound();

  // The issue's own vehicle (never the cookie) decides the odometer baseline.
  const vehicle = await getVehicleById(issue.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  const detailHref = `/vehicle/issues/${issue.id}`;
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={detailHref}
          aria-label="Back to issue"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Edit issue</h1>
          <p className="truncate text-sm text-muted-foreground">{formatVehicleName(vehicle)}</p>
        </div>
      </div>
      <IssueForm
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        issue={issue}
        cancelHref={detailHref}
      />
    </div>
  );
}
