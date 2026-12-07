import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PartForm } from "@/components/vehicle/part-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getPartById, getVehicleById, listMaintenanceLinkOptions } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";
import { partLabel } from "@/lib/vehicle/parts";

export default async function ReplacePartPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const oldPart = await getPartById(id);
  if (!oldPart) notFound();

  const detailHref = `/vehicle/parts/${oldPart.id}`;
  // Each part is replaced at most once (AD-8): nothing to do for a replaced part.
  if (oldPart.status === "replaced") redirect(detailHref);

  const vehicle = await getVehicleById(oldPart.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  const maintenanceOptions = await listMaintenanceLinkOptions(vehicle.id);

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
          <h1 className="text-xl font-semibold tracking-tight">Replace part</h1>
          <p className="truncate text-sm text-muted-foreground">
            {partLabel(oldPart)} · {formatVehicleName(vehicle)}
          </p>
        </div>
      </div>
      <PartForm
        mode="replace"
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        replaces={oldPart}
        maintenanceOptions={maintenanceOptions}
        cancelHref={detailHref}
      />
    </div>
  );
}
