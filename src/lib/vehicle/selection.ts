/** Cookie that remembers the selected vehicle on this device (AD-13). */
export const SELECTED_VEHICLE_COOKIE = "rose_vehicle";

interface SelectableVehicle {
  id: string;
  createdAt: string;
}

/**
 * Picks the vehicle a page should operate on (AD-13).
 * - cookie id that matches an active vehicle -> that vehicle
 * - otherwise (no cookie / stale / archived) -> the oldest active vehicle
 * - no active vehicles -> null (caller shows the empty state)
 *
 * The cookie is a preference only; it is never authorization.
 */
export function resolveSelectedVehicle<T extends SelectableVehicle>(
  activeVehicles: readonly T[],
  cookieId: string | null | undefined
): T | null {
  if (activeVehicles.length === 0) return null;

  if (cookieId) {
    const match = activeVehicles.find((v) => v.id === cookieId);
    if (match) return match;
  }

  let oldest = activeVehicles[0];
  for (const v of activeVehicles) {
    if (
      v.createdAt < oldest.createdAt ||
      (v.createdAt === oldest.createdAt && v.id < oldest.id)
    ) {
      oldest = v;
    }
  }
  return oldest;
}
