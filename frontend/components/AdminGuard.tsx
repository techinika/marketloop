"use client";

import type { ReactNode } from "react";

import { useSession } from "@/components/SessionContext";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, loading, openAuthSheet } = useSession();

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-4 py-24">
        <div className="skeleton h-6 w-48 rounded-lg" />
        <p className="text-sm text-muted">Verifying admin authorization...</p>
      </div>
    );
  }

  if (!user || !user.isAdmin) {
    return (
      <div className="flex flex-col items-center gap-4 py-24 text-center">
        <p className="text-base font-medium text-foreground">Super Admin access required</p>
        <button
          type="button"
          onClick={() => openAuthSheet("admin")}
          className="btn btn-primary"
        >
          Authorize Admin
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
