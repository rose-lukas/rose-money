import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ArchiveTireSetButton } from "@/components/vehicle/archive-tire-set-button";
import { TireSetForm } from "@/components/vehicle/tire-set-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getOpenInstallation, getTireSetById, getVehicleById } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";
import { tireSetLabel } from "@/lib/vehicle/tires";

export default async function EditTireSetPage({
  params,
}: {
  params: Promise<{ setId: string }>;
}) {
  const { setId } = await params;
  const set = await getTireSetById(setId);
  if (!set) notFound();

  // The set's own vehicle (never the cookie) is the context.
  const vehicle = await getVehicleById(set.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();
  const open = await getOpenInstallation(vehicle.id);
  const onVehicle = open?.tireSetId === set.id;
  const label = tireSetLabel(set);

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={`/vehicle/tires/${set.id}`}
          aria-label={`Back to ${label}`}
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Edit tire set</h1>
          <p className="truncate text-sm text-muted-foreground">
            {label} · {formatVehicleName(vehicle)}
          </p>
        </div>
      </div>
      <TireSetForm
        vehicleId={vehicle.id}
        today={getTodayToronto()}
        set={set}
        returnHref="/vehicle/tires"
      >
        {!set.archivedAt && (
          <div className="border-t pt-4">
            <ArchiveTireSetButton
              setId={set.id}
              vehicleId={vehicle.id}
              setLabel={label}
              onVehicle={onVehicle}
            />
          </div>
        )}
      </TireSetForm>
    </div>
  );
}
