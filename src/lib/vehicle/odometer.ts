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

export type EntryOdometerEvaluation = { kind: "ok" | "raises" | "regression" | "backdated" };

/**
 * Like `evaluateOdometer`, but aware of the entry's date so past maintenance
 * history can be logged without a prompt. A lower reading is only a
 * `regression` (needs confirmation) when the entry is dated today or later,
 * i.e. it claims to be current. When the entry is dated before `today`
 * (Toronto, injected) it is `backdated`: saved silently, and it never lowers
 * the vehicle's current odometer (DB triggers only raise it).
 */
export function evaluateEntryOdometer(
  currentKm: number,
  proposedKm: number,
  performedOn: string,
  today: string
): EntryOdometerEvaluation {
  const base = evaluateOdometer(currentKm, proposedKm);
  if (base.kind === "regression" && performedOn < today) return { kind: "backdated" };
  return base;
}
