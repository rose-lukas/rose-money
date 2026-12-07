import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { IssueForm } from "@/components/vehicle/issue-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getSelectedVehicle } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";

export default async function NewIssuePage() {
  const vehicle = await getSelectedVehicle();
  if (!vehicle) return <EmptyVehicleState />;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href="/vehicle/issues"
          aria-label="Back to issues"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Report issue</h1>
          <p className="truncate text-sm text-muted-foreground">{formatVehicleName(vehicle)}</p>
        </div>
      </div>
      <IssueForm
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        cancelHref="/vehicle/issues"
      />
    </div>
  );
}
