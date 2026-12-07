import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { MaintenanceForm } from "@/components/vehicle/maintenance-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getSelectedVehicle } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";
import { issueReturnHref, safeIssueId } from "@/lib/vehicle/issues";
import { initialServiceKeys } from "@/lib/vehicle/multi-service";

export default async function NewMaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; services?: string; issue?: string }>;
}) {
  const [{ service, services, issue }, vehicle] = await Promise.all([searchParams, getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  // "＋ Log the repair" from an issue's resolve page: save and cancel return there
  // (only a real uuid is ever put in the return link).
  const issueId = safeIssueId(issue);
  const returnHref = issueId ? issueReturnHref(issueId) : "/vehicle/log";

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={returnHref}
          aria-label={issueId ? "Back to resolve issue" : "Back to maintenance log"}
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">
            {issueId ? "Log the repair" : "Log maintenance"}
          </h1>
          <p className="truncate text-sm text-muted-foreground">{formatVehicleName(vehicle)}</p>
        </div>
      </div>
      <MaintenanceForm
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        initialServiceKeys={initialServiceKeys(service, services)}
        returnHref={returnHref}
      />
    </div>
  );
}
