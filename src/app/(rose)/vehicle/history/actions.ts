"use server";

import { getUserAccountId } from "@/lib/account";
import { countHistory } from "@/lib/vehicle/db/queries";
import { parseHistoryParams } from "@/lib/vehicle/history";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Live result count for the History filter sheet (UX §7). Read-only: takes the
 * same query string the page uses (`q`, `type`, `from`, `to`, `min`, `max`),
 * parses it with the pure `parseHistoryParams`, and counts matches in SQL.
 */
export async function countHistoryMatches(
  vehicleId: string,
  queryString: string
): Promise<{ count: number } | { error: string }> {
  await getUserAccountId(); // throws when unauthenticated (AD-12)
  if (!UUID_RE.test(vehicleId)) return { error: "Vehicle not found." };

  const params = Object.fromEntries(new URLSearchParams(queryString.slice(0, 2000)).entries());
  const { filter } = parseHistoryParams(params);
  try {
    return { count: await countHistory(vehicleId, filter) };
  } catch (error) {
    console.error("countHistoryMatches failed:", error);
    return { error: "Couldn't count results." };
  }
}
