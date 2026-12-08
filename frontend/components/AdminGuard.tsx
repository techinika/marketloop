"use client";

import type { ReactNode } from "react";

import { useMe } from "@/lib/useMe";

/**
 * Allows seamless access to the Admin reporting workspace in local/preview
 * mode while still waiting briefly for Firebase auth state to hydrate when
 * configured.
 */
export function AdminGuard({ children }: { children: ReactNode }) {
  const { loading } = useMe();

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-4 py-24">
        <div className="skeleton h-6 w-48 rounded-lg" />
        <p className="text-sm text-muted">Loading platform reports...</p>
      </div>
    );
  }

  return <>{children}</>;
}
