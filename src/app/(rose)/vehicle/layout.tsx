import { VehicleShell } from "@/components/vehicle/vehicle-shell";

// Chrome only (AD-13): the selected vehicle and auth are resolved per page,
// never here, because layouts are not re-rendered on client navigation.
export default function VehicleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <VehicleShell>{children}</VehicleShell>;
}
