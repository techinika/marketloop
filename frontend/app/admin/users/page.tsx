"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { formatPrice } from "@/lib/publicApi";
import { adminListUsers } from "@/lib/admin";
import { buildPlatformReport } from "@/lib/reports";
import type { AdminUserRow } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";

import { useSession } from "@/components/SessionContext";

export default function AdminUsersPage() {
  const { firebaseUser } = useSession();
  const [apiUsers, setApiUsers] = useState<AdminUserRow[] | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(firebaseUser));
  const [retryTick, setRetryTick] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void adminListUsers()
      .then((data) => {
        if (!cancelled) {
          setLoadError(null);
          setApiUsers(data.users);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load artisans & studios.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, retryTick]);

  const handleRetry = () => {
    setLoadError(null);
    setLoading(true);
    setRetryTick((n) => n + 1);
  };

  const report = useMemo(
    () => buildPlatformReport({ period: "all", apiUsers, includeLocal: !firebaseUser }),
    [apiUsers, firebaseUser],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return report.artisans;
    return report.artisans.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q),
    );
  }, [report.artisans, search]);

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="heading text-2xl text-foreground sm:text-3xl">Artisans &amp; Studios</h1>
        <p className="mt-1 text-sm text-muted">
          Active handcraft studios, regions, and cumulative marketplace earnings.
        </p>
      </div>

      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by studio name or region..."
        className="field w-full max-w-sm"
      />

      {loadError ? (
        <div className="card space-y-3 border-danger/30 bg-danger-soft p-6 text-sm text-danger">
          <p className="font-medium">Couldn&apos;t load studios</p>
          <p>{loadError}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="btn btn-secondary"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="skeleton h-64 w-full rounded-card" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="users"
          title="No studios found"
          description="Try a different search term or check back later."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs font-medium text-muted">
              <tr>
                <th className="px-6 py-3">Studio</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3 text-right">Active Crafts</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Gross Sales</th>
                <th className="px-6 py-3 text-right">Net Earnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.uid} className="transition-colors hover:bg-surface-muted/60">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">
                        {row.name.charAt(0).toUpperCase()}
                      </span>
                      <div>
                        <Link
                          href={`/artisan/${row.uid}`}
                          className="font-medium text-foreground hover:underline"
                        >
                          {row.name}
                        </Link>
                        <p className="text-xs text-muted">
                          {row.verified ? "Verified studio" : "Pending review"}
                          {row.rating ? ` · ★ ${row.rating.toFixed(1)}` : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-secondary">{row.region}</td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {row.activeListings}
                  </td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {row.ordersCount}
                  </td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {formatPrice(row.grossRwf, "RWF")}
                  </td>
                  <td className="tabular-nums-price px-6 py-3.5 text-right font-medium text-foreground">
                    {formatPrice(row.netRwf, "RWF")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
