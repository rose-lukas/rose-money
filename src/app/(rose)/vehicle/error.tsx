"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function VehicleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto max-w-md rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center"
    >
      <TriangleAlert className="mx-auto size-8 text-destructive" aria-hidden="true" />
      <h1 className="mt-3 text-lg font-semibold">Couldn&apos;t load this page</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Check your connection and try again.
      </p>
      <Button type="button" size="touch" className="mt-4" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
