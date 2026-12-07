import { EmptyVehicleState } from "@/components/vehicle/empty-vehicle-state";
import { IntervalList } from "@/components/vehicle/interval-list";
import { VehicleChip } from "@/components/vehicle/vehicle-chip";
import { loadIntervals } from "@/lib/vehicle/db/intervals";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import {
  getActiveVehicles,
  getSelectedVehicle,
  listMaintenance,
  listRotations,
} from "@/lib/vehicle/db/queries";
import { addableServices, buildEditorRows } from "@/lib/vehicle/intervals";
import { buildServiceStatusRows, pickLastDone } from "@/lib/vehicle/service-status";
import type { DoneRecord } from "@/lib/vehicle/types";

export default async function IntervalsPage() {
  const [vehicles, vehicle] = await Promise.all([getActiveVehicles(), getSelectedVehicle()]);
  if (!vehicle) return <EmptyVehicleState />;

  // loadIntervals seeds any missing default rows first (AD-5).
  const [intervals, maintenance, rotations] = await Promise.all([
    loadIntervals(vehicle.id),
    listMaintenance(vehicle.id),
    listRotations(vehicle.id),
  ]);

  const statusRows = buildServiceStatusRows({
    intervals,
    maintenance,
    rotations,
    currentKm: vehicle.currentOdometerKm,
    today: getTodayToronto(),
  });
  const rows = buildEditorRows(intervals, statusRows);
  const addable = addableServices(intervals.map((interval) => interval.serviceKey));

  const lastDoneByKey: Record<string, DoneRecord | null> = {};
  for (const key of [...intervals.map((i) => i.serviceKey), ...addable.map((s) => s.key)]) {
    lastDoneByKey[key] = pickLastDone(key, maintenance, rotations);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <header className="space-y-3">
        <h1 className="text-xl font-semibold tracking-tight">Service intervals</h1>
        <VehicleChip vehicles={vehicles} selectedId={vehicle.id} />
        <p className="text-sm text-muted-foreground">
          Intervals are used only to show each service&apos;s status on the dashboard. Nothing is
          scheduled or sent. Whichever comes first, distance or time, sets the status.
        </p>
      </header>

      {statusRows.length === 0 && intervals.length > 0 && (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          All intervals are off — status is hidden. Turn one on to see it on the dashboard.
        </p>
      )}

      <IntervalList
        vehicleId={vehicle.id}
        rows={rows}
        addable={addable}
        lastDoneByKey={lastDoneByKey}
      />
    </div>
  );
}
