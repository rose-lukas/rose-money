import Link from "next/link";
import { CarFront, Plus } from "lucide-react";
import { ArchiveVehicleButton } from "@/components/vehicle/archive-vehicle-button";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { getActiveVehicles, getArchivedVehicles } from "@/lib/vehicle/db/queries";
import { formatKm, formatVehicleName } from "@/lib/vehicle/format";

export default async function VehiclesPage() {
  const [active, archived] = await Promise.all([getActiveVehicles(), getArchivedVehicles()]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Vehicles</h1>
        <Link
          href="/vehicle/vehicles/new"
          className={cn(buttonVariants({ size: "touch" }))}
        >
          <Plus aria-hidden="true" />
          Add vehicle
        </Link>
      </div>

      {active.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center">
          <CarFront className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-sm text-muted-foreground">No active vehicles.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {active.map((v) => (
            <li key={v.id} className="rounded-xl border bg-card p-4">
              <div className="min-w-0">
                <p className="font-medium break-words">{formatVehicleName(v)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                  {v.plate ? `${v.plate} · ` : ""}
                  {formatKm(v.currentOdometerKm)}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/vehicle/vehicles/${v.id}/edit`}
                  className={cn(buttonVariants({ variant: "outline", size: "touch" }))}
                >
                  Edit
                  <span className="sr-only"> {formatVehicleName(v)}</span>
                </Link>
                <ArchiveVehicleButton vehicleId={v.id} vehicleName={formatVehicleName(v)} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className="group rounded-xl border">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-medium">
            Archived ({archived.length})
          </summary>
          <ul className="space-y-3 border-t p-4">
            {archived.map((v) => (
              <li key={v.id} className="min-w-0">
                <p className="font-medium break-words">{formatVehicleName(v)}</p>
                <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
                  {v.plate ? `${v.plate} · ` : ""}
                  {formatKm(v.currentOdometerKm)}
                  {v.archivedAt ? ` · archived ${formatDate(v.archivedAt)}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
