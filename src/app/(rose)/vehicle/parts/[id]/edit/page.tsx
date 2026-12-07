import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PartForm } from "@/components/vehicle/part-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getPartById, getVehicleById, listMaintenanceLinkOptions } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";
import { partLabel } from "@/lib/vehicle/parts";

export default async function EditPartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const part = await getPartById(id);
  if (!part) notFound();

  // The part's own vehicle (never the cookie) decides the odometer baseline.
  const vehicle = await getVehicleById(part.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  const maintenanceOptions = await listMaintenanceLinkOptions(vehicle.id, part.maintenanceEntryId);
  const detailHref = `/vehicle/parts/${part.id}`;

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={detailHref}
          aria-label="Back to part"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Edit part</h1>
          <p className="truncate text-sm text-muted-foreground">
            {partLabel(part)} · {formatVehicleName(vehicle)}
          </p>
        </div>
      </div>
      <PartForm
        mode="edit"
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        part={part}
        maintenanceOptions={maintenanceOptions}
        cancelHref={detailHref}
      />
    </div>
  );
}
