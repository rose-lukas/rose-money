import Link from "next/link";
import { CarFront } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Full-screen first-run state: no active vehicles (UX §9). */
export function EmptyVehicleState() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-white">
        <CarFront className="size-8" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-xl font-semibold tracking-tight">Add your first vehicle</h1>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">
        Add your car to start tracking.
      </p>
      <Link
        href="/vehicle/vehicles/new"
        className={cn(buttonVariants({ size: "touch" }), "mt-6")}
      >
        Add vehicle
      </Link>
    </div>
  );
}
