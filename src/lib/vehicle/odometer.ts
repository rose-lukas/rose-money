export type OdometerEvaluation = { kind: "ok" | "raises" | "regression" };

/**
 * Compares a proposed odometer reading with the vehicle's current one (AD-4).
 * - ok:         equal, nothing changes
 * - raises:     higher, accepted silently
 * - regression: lower, needs explicit confirmation before anything is written
 */
export function evaluateOdometer(currentKm: number, proposedKm: number): OdometerEvaluation {
  if (proposedKm > currentKm) return { kind: "raises" };
  if (proposedKm < currentKm) return { kind: "regression" };
  return { kind: "ok" };
}
