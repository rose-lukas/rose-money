import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ExpenseForm } from "@/components/vehicle/expense-form";
import { getTodayToronto } from "@/lib/vehicle/db/clock";
import { getExpenseById, getVehicleById } from "@/lib/vehicle/db/queries";
import { formatVehicleName } from "@/lib/vehicle/format";

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const expense = await getExpenseById(id);
  if (!expense) notFound();

  const vehicle = await getVehicleById(expense.vehicleId);
  if (!vehicle || vehicle.archivedAt) notFound();

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <div className="flex items-center gap-1">
        <Link
          href="/vehicle/expenses"
          aria-label="Back to expenses"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Edit expense</h1>
          <p className="truncate text-sm text-muted-foreground">{formatVehicleName(vehicle)}</p>
        </div>
      </div>
      <ExpenseForm
        vehicleId={vehicle.id}
        today={getTodayToronto()}
        expense={expense}
        cancelHref="/vehicle/expenses"
      />
    </div>
  );
}
