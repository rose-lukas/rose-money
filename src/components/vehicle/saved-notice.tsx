"use client";

import { useEffect, useState } from "react";

/** Success message (role=status) that hides itself after 4 s (UX §9). */
export function SavedNotice({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status">
      {visible && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          {children}
        </p>
      )}
    </div>
  );
}
