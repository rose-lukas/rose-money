import { Skeleton } from "@/components/ui/skeleton";

// Shown while any /vehicle route streams in (UX-DR9: skeletons, no spinner-only screens).
export default function VehicleLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading vehicle"
      className="mx-auto max-w-2xl space-y-4 lg:max-w-3xl"
    >
      <div className="space-y-2">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
