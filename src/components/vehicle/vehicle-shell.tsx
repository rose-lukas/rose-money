"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CarFront, CircleAlert, CircleDot, ClipboardList, Cog, Ellipsis, History, House, Plus, Receipt, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

const iconProps = { className: "size-5", "aria-hidden": true } as const;

/** Bottom bar (UX §2.2): Home · Tires · ＋Log · History · More. */
const HOME_ITEM: NavItem = { href: "/vehicle", label: "Home", icon: <House {...iconProps} /> };
const TIRES_ITEM: NavItem = {
  href: "/vehicle/tires",
  label: "Tires",
  icon: <CircleDot {...iconProps} />,
};
const HISTORY_ITEM: NavItem = {
  href: "/vehicle/history",
  label: "History",
  icon: <History {...iconProps} />,
};

/** The raised centre action: log maintenance (UX §2.2). */
const LOG_NEW_HREF = "/vehicle/log/new";

/** Destinations inside the More sheet (also flat in the desktop sidebar). */
const LOG_ITEM: NavItem = {
  href: "/vehicle/log",
  label: "Maintenance log",
  icon: <ClipboardList {...iconProps} />,
};
const PARTS_ITEM: NavItem = { href: "/vehicle/parts", label: "Parts", icon: <Cog {...iconProps} /> };
const EXPENSES_ITEM: NavItem = {
  href: "/vehicle/expenses",
  label: "Expenses",
  icon: <Receipt {...iconProps} />,
};
const ISSUES_ITEM: NavItem = {
  href: "/vehicle/issues",
  label: "Issues",
  icon: <CircleAlert {...iconProps} />,
};
const INTERVALS_ITEM: NavItem = {
  href: "/vehicle/intervals",
  label: "Service intervals",
  icon: <SlidersHorizontal {...iconProps} />,
};
const VEHICLES_ITEM: NavItem = {
  href: "/vehicle/vehicles",
  label: "Vehicles",
  icon: <CarFront {...iconProps} />,
};

/** UX §2.2 order: Log, Parts, Expenses, Issues, Intervals, Vehicles. */
const MORE_NAV: NavItem[] = [
  LOG_ITEM,
  PARTS_ITEM,
  EXPENSES_ITEM,
  ISSUES_ITEM,
  INTERVALS_ITEM,
  VEHICLES_ITEM,
];

/** Desktop order per UX §2.2: Dashboard · Log · Tires · Parts · Expenses · Issues · History · Intervals · Vehicles. */
const sideNav: NavItem[] = [
  { ...HOME_ITEM, label: "Dashboard" },
  LOG_ITEM,
  TIRES_ITEM,
  PARTS_ITEM,
  EXPENSES_ITEM,
  ISSUES_ITEM,
  HISTORY_ITEM,
  INTERVALS_ITEM,
  VEHICLES_ITEM,
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/vehicle") return pathname === "/vehicle";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Add/edit/replace/resolve forms get the whole screen (keyboard room), per UX §6. */
function isFormRoute(pathname: string): boolean {
  return (
    /\/(new|edit|replace|resolve)$/.test(pathname) || /^\/vehicle\/log\/[^/]+$/.test(pathname)
  );
}

export function VehicleShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const hideBottomNav = isFormRoute(pathname);
  const moreActive = MORE_NAV.some((item) => isActive(pathname, item.href));

  return (
    <>
      {/* Content */}
      <div
        className={cn(
          "px-4 py-5 sm:ml-56 sm:px-6 sm:py-6 sm:pb-6",
          hideBottomNav ? "pb-8" : "pb-24"
        )}
      >
        {children}
      </div>

      {/* Mobile bottom navigation */}
      {!hideBottomNav && (
        <nav
          aria-label="Vehicle"
          className="safe-bottom fixed right-0 bottom-0 left-0 z-50 border-t bg-background/80 backdrop-blur-lg sm:hidden"
        >
          <div className="flex items-center justify-around px-1">
            <Link
              href={HOME_ITEM.href}
              aria-current={isActive(pathname, HOME_ITEM.href) ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs transition-colors",
                isActive(pathname, HOME_ITEM.href)
                  ? "font-semibold text-primary"
                  : "text-muted-foreground"
              )}
            >
              {HOME_ITEM.icon}
              <span>{HOME_ITEM.label}</span>
            </Link>

            <Link
              href={TIRES_ITEM.href}
              aria-current={isActive(pathname, TIRES_ITEM.href) ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs transition-colors",
                isActive(pathname, TIRES_ITEM.href)
                  ? "font-semibold text-primary"
                  : "text-muted-foreground"
              )}
            >
              {TIRES_ITEM.icon}
              <span>{TIRES_ITEM.label}</span>
            </Link>

            <Link
              href={LOG_NEW_HREF}
              aria-label="Log maintenance"
              className="relative -mt-3 flex min-h-14 flex-1 flex-col items-center gap-0.5 py-2 text-xs text-muted-foreground transition-colors"
            >
              <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                <Plus className="size-5" aria-hidden="true" />
              </span>
              <span className="mt-1">Log</span>
            </Link>

            <Link
              href={HISTORY_ITEM.href}
              aria-current={isActive(pathname, HISTORY_ITEM.href) ? "page" : undefined}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs transition-colors",
                isActive(pathname, HISTORY_ITEM.href)
                  ? "font-semibold text-primary"
                  : "text-muted-foreground"
              )}
            >
              {HISTORY_ITEM.icon}
              <span>{HISTORY_ITEM.label}</span>
            </Link>

            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(true)}
              className={cn(
                "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs transition-colors",
                moreActive ? "font-semibold text-primary" : "text-muted-foreground"
              )}
            >
              <Ellipsis className="size-5" aria-hidden="true" />
              <span>More</span>
            </button>
          </div>
        </nav>
      )}

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent>
          <SheetTitle>More</SheetTitle>
          <ul className="mt-3 space-y-1">
            {MORE_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-base",
                    isActive(pathname, item.href)
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  )}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>

      {/* Desktop sidebar navigation */}
      <aside className="fixed top-14 left-0 hidden h-[calc(100vh-3.5rem)] w-56 border-r bg-background/50 p-4 backdrop-blur-sm sm:block">
        <nav aria-label="Vehicle" className="space-y-1">
          <Link
            href={LOG_NEW_HREF}
            className={cn(buttonVariants({ size: "touch" }), "mb-3 w-full")}
          >
            <Plus aria-hidden="true" />
            Log maintenance
          </Link>
          {sideNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
