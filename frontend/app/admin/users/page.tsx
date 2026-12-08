"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { formatPrice } from "@/lib/publicApi";
import { adminListUsers } from "@/lib/admin";
import { buildPlatformReport } from "@/lib/reports";
import type { AdminUserRow } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";

export default function AdminUsersPage() {
  const [apiUsers, setApiUsers] = useState<AdminUserRow[] | undefined>(undefined);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    void adminListUsers()
      .then((data) => {
        if (!cancelled) setApiUsers(data.users);
      })
      .catch(() => {
        if (!cancelled) setApiUsers(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const report = useMemo(() => buildPlatformReport({ period: "all", apiUsers }), [apiUsers]);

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">Artisans & Studios</h1>
          <p className="mt-1 text-sm text-muted">
            Active handcraft studios, regions, and cumulative marketplace earnings.
          </p>
        </div>
        <Link href="/admin" className="btn btn-primary h-9 px-3.5 text-xs">
          Back to reports
        </Link>
      </div>

      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by studio name or region..."
        className="field w-full max-w-sm"
      />

      {rows.length === 0 ? (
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
