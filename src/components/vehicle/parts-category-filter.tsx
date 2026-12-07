"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { PART_CATEGORIES, partCategoryLabel, type PartStatusFilter } from "@/lib/vehicle/parts";
import { fieldClass } from "./chip-classes";

interface PartsCategoryFilterProps {
  status: PartStatusFilter;
  /** Selected category key, or "" for all. */
  category: string;
}

/** Category select for the Parts list; navigates with the current status kept (UX §6.4). */
export function PartsCategoryFilter({ status, category }: PartsCategoryFilterProps) {
  const router = useRouter();

  function onChange(next: string) {
    const params = new URLSearchParams();
    if (status !== "installed") params.set("status", status);
    if (next) params.set("category", next);
    const query = params.toString();
    router.push(query ? `/vehicle/parts?${query}` : "/vehicle/parts");
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor="parts-category" className="text-sm font-medium">
        Category
      </label>
      <select
        id="parts-category"
        value={category}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldClass, "min-h-11")}
      >
        <option value="">All categories</option>
        {PART_CATEGORIES.map((key) => (
          <option key={key} value={key}>
            {partCategoryLabel(key)}
          </option>
        ))}
      </select>
    </div>
  );
}
