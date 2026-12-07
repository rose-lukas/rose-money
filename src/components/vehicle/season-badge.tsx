import { CloudSun, Snowflake, Sun } from "lucide-react";
import { TIRE_SEASON_LABELS } from "@/lib/vehicle/tires";
import type { TireSeason } from "@/lib/vehicle/types";

const ICONS = { summer: Sun, winter: Snowflake, all_season: CloudSun } as const;

/** Season as icon + text (never colour alone; UX §11). */
export function SeasonBadge({ season }: { season: TireSeason }) {
  const Icon = ICONS[season];
  return (
    <span className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-0.5 text-xs font-medium">
      <Icon className="size-3.5" aria-hidden="true" />
      {TIRE_SEASON_LABELS[season]}
    </span>
  );
}
