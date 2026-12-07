import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { MaintenanceForm } from "@/components/vehicle/maintenance-form";
import { ResolvedIssueChips } from "@/components/vehicle/resolved-issue-chips";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getMaintenanceById, getVehicleById, listIssuesResolvedBy } from "@/lib/vehicle/db/queries";
import { serviceLabel } from "@/lib/vehicle/catalog";
import { formatVehicleName } from "@/lib/vehicle/format";

export default async function EditMaintenancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const entry = await getMaintenanceById(id);
  if (!entry) notFound();

  // The entry's own vehicle (never the cookie) decides the odometer baseline.
  const vehicle = await getVehicleById(entry.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  // Issues that name this entry as their fix (FR-23). A failure here (e.g.
  // migration 011 not applied yet) must not take the entry page down.
  const resolvedIssues = await listIssuesResolvedBy("maintenance", entry.id).catch((error) => {
    console.error("Linked issues failed:", error);
    return [];
  });

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href="/vehicle/log"
          aria-label="Back to maintenance log"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Edit entry</h1>
          <p className="truncate text-sm text-muted-foreground">
            {serviceLabel(entry.serviceKey)} · {formatVehicleName(vehicle)}
          </p>
        </div>
      </div>
      <ResolvedIssueChips issues={resolvedIssues} />
      <MaintenanceForm
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        entry={entry}
        returnHref="/vehicle/log"
      />
    </div>
  );
}
