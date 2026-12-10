"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { formatPrice } from "@/lib/publicApi";
import {
  adminFetchStats,
  adminListOrders,
  adminListUsers,
} from "@/lib/admin";
import { updateLocalOrderStatus } from "@/lib/localMarket";
import {
  buildPlatformReport,
  downloadOrdersCsv,
  type ReportPeriod,
} from "@/lib/reports";
import { invoiceFromPlatformRecord, type InvoiceData } from "@/lib/invoices";
import { DocumentModal } from "@/components/documents/DocumentModal";
import { InvoiceSheet } from "@/components/documents/InvoiceDocument";
import { AdminReportSheet } from "@/components/documents/AdminReportDocument";
import type { AdminOrderRow, AdminStats, AdminUserRow } from "@/types";
import { useSession } from "@/components/SessionContext";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/Toast";

const RevenueBarChart = dynamic(
  () => import("@/components/RevenueBarChart").then((m) => m.RevenueBarChart),
  { ssr: false, loading: () => <div className="skeleton h-40 w-full rounded-xl" /> },
);

type OrderFilter = "all" | "held" | "released" | "refund_requested";

const PERIOD_OPTIONS: Array<{ id: ReportPeriod; label: string }> = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "All time" },
];

function formatDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function escrowText(status: string): { label: string; cls: string } {
  if (status === "released") return { label: "Released", cls: "text-success" };
  if (status === "refund_requested") return { label: "Needs review", cls: "text-danger" };
  if (status === "refunded") return { label: "Refunded", cls: "text-muted" };
  if (status === "failed") return { label: "Failed", cls: "text-danger" };
  if (status === "pending_payment") return { label: "Pending payment", cls: "text-muted" };
  return { label: "In escrow", cls: "text-warning" };
}

export default function AdminOverviewPage() {
  const { toast } = useToast();
  const { firebaseUser } = useSession();
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [search, setSearch] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [apiStats, setApiStats] = useState<AdminStats | null>(null);
  const [apiOrders, setApiOrders] = useState<AdminOrderRow[] | undefined>(undefined);
  const [apiUsers, setApiUsers] = useState<AdminUserRow[] | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(firebaseUser));
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<InvoiceData | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void Promise.all([
      adminFetchStats(),
      adminListOrders().then((r) => r.orders),
      adminListUsers().then((r) => r.users),
    ])
      .then(([statsData, ordersData, usersData]) => {
        if (cancelled) return;
        setLoadError(null);
        setApiStats(statsData);
        setApiOrders(ordersData);
        setApiUsers(usersData);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Could not load platform reports.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, refreshTick]);

  const handleRetry = () => {
    setLoadError(null);
    setLoading(true);
    setRefreshTick((n) => n + 1);
  };

  const report = useMemo(() => {
    return buildPlatformReport({
      period,
      apiStats,
      apiOrders,
      apiUsers,
      includeLocal: !firebaseUser,
    });
  }, [period, apiStats, apiOrders, apiUsers, firebaseUser]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.orders.filter((o) => {
      if (orderFilter !== "all" && o.escrowStatus !== orderFilter) return false;
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.productTitle.toLowerCase().includes(q) ||
        o.artisanName.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q)
      );
    });
  }, [report.orders, orderFilter, search]);

  const handleReleaseLocal = (orderId: string) => {
    const updated = updateLocalOrderStatus(orderId, "delivered");
    if (!updated) return;
    setRefreshTick((n) => n + 1);
    toast({
      title: "Escrow released",
      description: `Order ${orderId} marked delivered and funds released.`,
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">
            Platform Reports
          </h1>
          <p className="mt-1 text-sm text-muted">
            Whole-platform sales volume, marketplace fees, escrow balance, and artisan performance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={cn(
                  "min-h-[34px] rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
                  period === opt.id
                    ? "bg-accent text-white"
                    : "text-secondary hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="btn btn-secondary min-h-[42px] px-4 text-sm"
          >
            Print / Save Report
          </button>
          <button
            type="button"
            onClick={() => downloadOrdersCsv(`handi-platform-report-${period}.csv`, report.orders)}
            className="btn btn-primary min-h-[42px] px-4 text-sm"
          >
            Export CSV
          </button>
        </div>
      </div>

      {loadError ? (
        <div className="card space-y-3 border-danger/30 bg-danger-soft p-6 text-sm text-danger">
          <p className="font-medium">Couldn&apos;t load platform reports</p>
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
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="skeleton h-28 w-full rounded-card" />
          <div className="skeleton h-28 w-full rounded-card" />
          <div className="skeleton h-28 w-full rounded-card" />
          <div className="skeleton h-28 w-full rounded-card" />
        </div>
      ) : null}

      {/* 4-Column Platform KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card p-5">
          <p className="text-xs font-medium text-muted">Platform GMV</p>
          <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {formatPrice(report.totalGmvRwf, "RWF")}
          </p>
          <p className="tabular-nums-price mt-1 text-xs text-muted">
            {report.totalOrders} orders · {report.totalUnits} crafts
          </p>
        </div>

        <div className="card p-5">
          <p className="text-xs font-medium text-muted">Platform revenue (5%)</p>
          <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-accent-strong">
            {formatPrice(report.platformFeesRwf, "RWF")}
          </p>
          <p className="mt-1 text-xs text-muted">Commission earned</p>
        </div>

        <div className="card p-5">
          <p className="text-xs font-medium text-muted">Held in escrow</p>
          <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {formatPrice(report.escrowHeldRwf, "RWF")}
          </p>
          <p className={cn("mt-1 text-xs", report.needsAttentionCount > 0 ? "text-danger" : "text-muted")}>
            {report.needsAttentionCount > 0
              ? `${report.needsAttentionCount} order needs review`
              : `Released: ${formatPrice(report.releasedRwf, "RWF")}`}
          </p>
        </div>

        <div className="card p-5">
          <p className="text-xs font-medium text-muted">Marketplace catalog</p>
          <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
            {report.activeListingsCount} crafts
          </p>
          <p className="tabular-nums-price mt-1 text-xs text-muted">
            {report.totalArtisansCount} studios · {report.fulfillmentRatePct}% fulfilled
          </p>
        </div>
      </div>

      {/* Visual Analytics Split */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section className="card p-6">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">Platform volume trend</h2>
              <p className="mt-0.5 text-xs text-muted">
                Total marketplace sales across all artisan studios.
              </p>
            </div>
            <span className="tabular-nums-price text-xs text-muted">
              {report.totalOrders} total orders
            </span>
          </div>
          <div className="mt-4">
            <RevenueBarChart buckets={report.trend} />
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-semibold text-foreground">Revenue by category</h2>
          <p className="mt-0.5 text-xs text-muted">Top-performing African handcraft categories.</p>
          {report.categories.length === 0 ? (
            <p className="mt-8 text-sm text-muted">No category sales in this period.</p>
          ) : (
            <ul className="mt-5 space-y-4">
              {report.categories.map((cat) => (
                <li key={cat.category}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground">{cat.category}</span>
                    <span className="tabular-nums-price text-xs text-secondary">
                      {formatPrice(cat.gmvRwf, "RWF")} · {cat.sharePct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${Math.max(4, cat.sharePct)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Artisan Studios Performance & Payouts */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Artisan studio performance</h2>
            <p className="mt-0.5 text-xs text-muted">
              Breakdown of gross sales, platform fee, and net studio earnings.
            </p>
          </div>
          <Link href="/admin/users" className="text-xs font-medium text-accent hover:underline">
            View all users →
          </Link>
        </div>

        <ul className="divide-y divide-border md:hidden">
          {report.artisans.map((artisan) => (
            <li key={`ma-${artisan.uid}`} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    href={`/artisan/${artisan.uid}`}
                    className="block truncate text-sm font-medium text-foreground hover:underline"
                  >
                    {artisan.name}
                  </Link>
                  <p className="text-xs text-muted">
                    {artisan.region} · {artisan.verified ? "Verified studio" : "Pending verification"}
                    {artisan.rating ? ` · ★ ${artisan.rating.toFixed(1)}` : ""}
                  </p>
                </div>
                <span className="tabular-nums-price shrink-0 text-sm font-semibold text-foreground">
                  {formatPrice(artisan.netRwf, "RWF")}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{artisan.activeListings} crafts · {artisan.ordersCount} orders</span>
                <span>Gross {formatPrice(artisan.grossRwf, "RWF")}</span>
              </div>
            </li>
          ))}
        </ul>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs font-medium text-muted">
              <tr>
                <th className="px-6 py-3">Artisan Studio</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3 text-right">Crafts</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Gross Sales</th>
                <th className="px-4 py-3 text-right">Fee (5%)</th>
                <th className="px-6 py-3 text-right">Net Payout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.artisans.map((artisan) => (
                <tr key={artisan.uid} className="transition-colors hover:bg-surface-muted/60">
                  <td className="px-6 py-3.5">
                    <Link
                      href={`/artisan/${artisan.uid}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {artisan.name}
                    </Link>
                    <p className="text-xs text-muted">
                      {artisan.verified ? "Verified studio" : "Pending verification"}
                      {artisan.rating ? ` · ★ ${artisan.rating.toFixed(1)}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-secondary">{artisan.region}</td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {artisan.activeListings}
                  </td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {artisan.ordersCount}
                  </td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                    {formatPrice(artisan.grossRwf, "RWF")}
                  </td>
                  <td className="tabular-nums-price px-4 py-3.5 text-right text-muted">
                    {formatPrice(artisan.feeRwf, "RWF")}
                  </td>
                  <td className="tabular-nums-price px-6 py-3.5 text-right font-medium text-foreground">
                    {formatPrice(artisan.netRwf, "RWF")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Whole-Platform Orders & Escrow Table */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Platform orders & escrow ledger</h2>
            <p className="mt-0.5 text-xs text-muted">
              Real-time log across all buyers and artisan studios.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order, craft, artisan..."
              className="field h-9 w-56 text-xs"
            />
            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "held", label: "In escrow" },
                  { id: "released", label: "Released" },
                  { id: "refund_requested", label: "Review" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOrderFilter(f.id)}
                  className={cn(
                    "rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors",
                    orderFilter === f.id
                      ? "bg-surface text-foreground shadow-soft"
                      : "text-secondary hover:text-foreground",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted">
            No orders match this filter.
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden">
              {filteredOrders.map((order) => {
                const statusMeta = escrowText(order.escrowStatus);
                return (
                  <li key={`mo-${order.id}-${order.productId}`} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/product/${order.productId}`}
                          className="block truncate text-sm font-medium text-foreground hover:underline"
                        >
                          {order.productTitle}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted">
                          {order.artisanName} → {order.buyerName} · {formatDate(order.createdAt)}
                        </p>
                      </div>
                      <span className={cn("shrink-0 text-xs font-medium", statusMeta.cls)}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="tabular-nums-price font-semibold text-foreground">
                        {formatPrice(order.amount, order.currency)}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(invoiceFromPlatformRecord(order, "admin"))}
                          className="min-h-[36px] font-medium text-secondary hover:text-foreground hover:underline"
                        >
                          Invoice
                        </button>
                        {order.source === "local" && order.escrowStatus === "held" ? (
                          <button
                            type="button"
                            onClick={() => handleReleaseLocal(order.id)}
                            className="min-h-[36px] font-medium text-accent hover:underline"
                          >
                            Release escrow
                          </button>
                        ) : order.source === "api" ? (
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="min-h-[36px] inline-flex items-center font-medium text-accent hover:underline"
                          >
                            Inspect
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                  <tr>
                    <th className="px-6 py-3">Order</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Craft</th>
                    <th className="px-4 py-3">Artisan</th>
                    <th className="px-4 py-3">Buyer</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Escrow</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredOrders.map((order) => {
                    const statusMeta = escrowText(order.escrowStatus);
                    return (
                      <tr key={`${order.id}-${order.productId}`} className="transition-colors hover:bg-surface-muted/60">
                        <td className="tabular-nums-price px-6 py-3 font-mono text-xs text-secondary">
                          {order.id}
                        </td>
                        <td className="tabular-nums-price px-4 py-3 text-xs text-muted">
                          {formatDate(order.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/product/${order.productId}`}
                            className="font-medium text-foreground hover:underline"
                          >
                            {order.productTitle}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-secondary">{order.artisanName}</td>
                        <td className="px-4 py-3 text-secondary">{order.buyerName}</td>
                        <td className="tabular-nums-price px-4 py-3 text-right font-medium text-foreground">
                          {formatPrice(order.amount, order.currency)}
                        </td>
                        <td className={cn("px-4 py-3 text-xs font-medium", statusMeta.cls)}>
                          {statusMeta.label}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setActiveInvoice(invoiceFromPlatformRecord(order, "admin"))}
                              className="text-xs font-medium text-secondary hover:text-foreground hover:underline"
                            >
                              Invoice
                            </button>
                            {order.source === "local" && order.escrowStatus === "held" ? (
                              <button
                                type="button"
                                onClick={() => handleReleaseLocal(order.id)}
                                className="text-xs font-medium text-accent hover:underline"
                              >
                                Release escrow
                              </button>
                            ) : order.source === "api" ? (
                              <Link
                                href={`/admin/orders/${order.id}`}
                                className="text-xs font-medium text-accent hover:underline"
                              >
                                Inspect
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <DocumentModal
        open={reportModalOpen}
        title="Platform Performance & Escrow Report"
        onClose={() => setReportModalOpen(false)}
      >
        <AdminReportSheet report={report} period={period} />
      </DocumentModal>

      <DocumentModal
        open={Boolean(activeInvoice)}
        title={activeInvoice ? `Invoice · ${activeInvoice.invoiceNumber}` : "Invoice"}
        onClose={() => setActiveInvoice(null)}
      >
        {activeInvoice && <InvoiceSheet invoice={activeInvoice} />}
      </DocumentModal>
    </div>
  );
}
