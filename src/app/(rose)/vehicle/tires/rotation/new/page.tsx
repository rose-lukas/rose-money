import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { RotationForm } from "@/components/vehicle/rotation-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getActiveSet, getSelectedVehicle, listTireSets } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";

export default async function NewRotationPage() {
  const vehicle = await getSelectedVehicle();
  if (!vehicle) return <EmptyVehicleState />;

  const [sets, active] = await Promise.all([listTireSets(vehicle.id), getActiveSet(vehicle.id)]);

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href="/vehicle/tires"
          aria-label="Back to tires"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Record rotation</h1>
          <p className="truncate text-sm text-muted-foreground">{formatVehicleName(vehicle)}</p>
        </div>
      </div>
      <RotationForm
        vehicleId={vehicle.id}
        currentKm={vehicle.currentOdometerKm}
        today={getTodayToronto()}
        sets={sets.filter((set) => !set.archivedAt)}
        defaultSetId={active?.set.id ?? null}
        returnHref="/vehicle/tires"
      />
    </div>
  );
}
