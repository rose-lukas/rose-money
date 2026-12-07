/** Shared message for every write blocked because the vehicle is archived or gone. */
export const ARCHIVED_VEHICLE_ERROR = "Vehicle not found, or it is archived.";

/**
 * Archived vehicles are read-only. Returns the `{ error }` action result to
 * hand back when the vehicle can't be written to, or null when it can.
 */
export function vehicleWriteError(
  vehicle: { archivedAt: string | null } | null
): { error: string } | null {
  return vehicle && !vehicle.archivedAt ? null : { error: ARCHIVED_VEHICLE_ERROR };
}
