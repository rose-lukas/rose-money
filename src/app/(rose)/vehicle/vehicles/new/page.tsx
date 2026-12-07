import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { VehicleForm } from "@/components/vehicle/vehicle-form";
import { getActiveVehicles } from "@/lib/vehicle/db/queries";

export default async function NewVehiclePage() {
  const hasVehicles = (await getActiveVehicles()).length > 0;
  const returnHref = hasVehicles ? "/vehicle/vehicles" : "/vehicle";

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href={returnHref}
          aria-label="Back"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">
          {hasVehicles ? "Add vehicle" : "Add your first vehicle"}
        </h1>
      </div>
      <VehicleForm returnHref={returnHref} />
    </div>
  );
}
