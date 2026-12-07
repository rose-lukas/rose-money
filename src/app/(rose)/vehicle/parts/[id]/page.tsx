import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { PartChain } from "@/components/vehicle/part-chain";
import { ResolvedIssueChips } from "@/components/vehicle/resolved-issue-chips";
import { SavedNotice } from "@/components/vehicle/saved-notice";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { serviceLabel } from "@/lib/vehicle/catalog";
import {
  getMaintenanceById,
  getPartById,
  getVehicleById,
  listIssuesResolvedBy,
  listParts,
} from "@/lib/vehicle/db/queries";
import { formatCalendarDate, formatKm } from "@/lib/vehicle/format";
import { buildPartChain, partCategoryLabel, partLabel } from "@/lib/vehicle/parts";

/** Whitelisted success messages (`?notice=`); anything else is ignored. */
const NOTICES: Record<string, string> = {
  "part-saved": "Part saved.",
  "part-replaced": "Part replaced.",
};

export default async function PartDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const part = await getPartById(id);
  if (!part) notFound();

  // The part's own vehicle (never the cookie) supplies the odometer for "so far".
  const vehicle = await getVehicleById(part.vehicleId);
  if (!vehicle) notFound();

  const [allParts, entry, resolvedIssues] = await Promise.all([
    listParts(vehicle.id),
    part.maintenanceEntryId ? getMaintenanceById(part.maintenanceEntryId) : Promise.resolve(null),
    // A failure here (e.g. migration 011 not applied yet) must not take the part page down.
    listIssuesResolvedBy("part", part.id).catch((error) => {
      console.error("Linked issues failed:", error);
      return [];
    }),
  ]);
  const chain = buildPartChain(allParts, part.id, vehicle.currentOdometerKm);

  const facts: { label: string; value: React.ReactNode; mono?: boolean }[] = [
    { label: "Category", value: partCategoryLabel(part.category) },
    ...(part.partNumber ? [{ label: "Part number", value: part.partNumber, mono: true }] : []),
    { label: "Installed", value: formatCalendarDate(part.installedOn) },
    ...(part.installedOdometerKm !== null
      ? [{ label: "Install odometer", value: formatKm(part.installedOdometerKm) }]
      : []),
    ...(part.status === "replaced" && part.replacedOn
      ? [
          { label: "Replaced", value: formatCalendarDate(part.replacedOn) },
          ...(part.replacedOdometerKm !== null
            ? [{ label: "Replaced at", value: formatKm(part.replacedOdometerKm) }]
            : []),
        ]
      : []),
    ...(part.costCad ? [{ label: "Cost", value: formatCurrency(part.costCad) }] : []),
    ...(part.vendor ? [{ label: "Vendor", value: part.vendor }] : []),
    ...(entry
      ? [
          {
            label: "Maintenance entry",
            value: (
              <Link
                href={`/vehicle/log/${entry.id}`}
                className="text-primary underline-offset-4 hover:underline"
              >
                {serviceLabel(entry.serviceKey)} · {formatCalendarDate(entry.performedOn)}
              </Link>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-start gap-1">
        <Link
          href="/vehicle/parts"
          aria-label="Back to parts"
          className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1 space-y-1 pt-1.5">
          <h1 className="text-xl font-semibold tracking-tight break-words">{partLabel(part)}</h1>
          <p className="text-sm text-muted-foreground">
            {part.status === "replaced" ? "Replaced" : "Installed"}
          </p>
        </div>
        <Link
          href={`/vehicle/parts/${part.id}/edit`}
          className={cn(buttonVariants({ variant: "outline", size: "touch" }), "shrink-0")}
        >
          Edit
          <span className="sr-only"> part</span>
        </Link>
      </div>

      {notice && NOTICES[notice] && <SavedNotice>{NOTICES[notice]}</SavedNotice>}

      <ResolvedIssueChips issues={resolvedIssues} />

      <section aria-labelledby="part-facts" className="rounded-xl border bg-card p-4">
        <h2 id="part-facts" className="sr-only">
          Details
        </h2>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="contents">
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className={cn("text-right break-words", fact.mono && "font-mono break-all")}>
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        {part.notes && (
          <p className="mt-3 border-t pt-3 text-sm break-words whitespace-pre-line text-muted-foreground">
            {part.notes}
          </p>
        )}
      </section>

      {part.status === "installed" && !vehicle.archivedAt && (
        <Link
          href={`/vehicle/parts/${part.id}/replace`}
          className={cn(buttonVariants({ size: "touch" }), "w-full sm:w-auto")}
        >
          Replace this part
        </Link>
      )}

      <section aria-labelledby="chain-heading" className="space-y-3">
        <h2 id="chain-heading" className="text-sm font-medium text-muted-foreground">
          Replacement chain
        </h2>
        <PartChain nodes={chain} />
        {chain.length === 1 && (
          <p className="text-sm text-muted-foreground">
            {part.status === "installed"
              ? "Not replaced yet. When you replace it, the history shows up here."
              : "Nothing else in this chain."}
          </p>
        )}
      </section>
    </div>
  );
}
