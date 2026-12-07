import { vehicleWriteError } from "@/lib/vehicle/archive";
import { getVehicleById } from "@/lib/vehicle/db/queries";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Shared write guard for actions that change an existing record: loads the
 * vehicle and returns `{ error }` when it is missing or archived, else null.
 */
export async function guardVehicleWritable(vehicleId: string): Promise<{ error: string } | null> {
  if (!UUID_RE.test(vehicleId)) return vehicleWriteError(null);
  return vehicleWriteError(await getVehicleById(vehicleId));
}
