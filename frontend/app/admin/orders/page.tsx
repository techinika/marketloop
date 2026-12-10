"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { formatPrice } from "@/lib/publicApi";
import { adminListOrders } from "@/lib/admin";
import { updateLocalOrderStatus } from "@/lib/localMarket";
import { buildPlatformReport, downloadOrdersCsv } from "@/lib/reports";
import { invoiceFromPlatformRecord, type InvoiceData } from "@/lib/invoices";
import { DocumentModal } from "@/components/documents/DocumentModal";
import { InvoiceSheet } from "@/components/documents/InvoiceDocument";
import { AdminReportSheet } from "@/components/documents/AdminReportDocument";
import type { AdminOrderRow, EscrowStatus } from "@/types";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";

const STATUS_OPTIONS: Array<{ value: EscrowStatus | ""; label: string }> = [
  { value: "", label: "All statuses" },
  { value: "held", label: "Held in escrow" },
  { value: "released", label: "Released" },
  { value: "refund_requested", label: "Needs review" },
  { value: "refunded", label: "Refunded" },
  { value: "failed", label: "Failed" },
  { value: "pending_payment", label: "Pending payment" },
];

function formatDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusClass(status: string): string {
  if (status === "released") return "text-success";
  if (status === "refund_requested" || status === "failed") return "text-danger";
  if (status === "pending_payment" || status === "refunded") return "text-muted";
  return "text-warning";
}

import { useSession } from "@/components/SessionContext";

export default function AdminOrdersPage() {
  const { toast } = useToast();
  const { firebaseUser } = useSession();
  const [apiRows, setApiRows] = useState<AdminOrderRow[] | undefined>(undefined);
  const [status, setStatus] = useState<EscrowStatus | "">("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(firebaseUser));
  const [refreshTick, setRefreshTick] = useState(0);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<InvoiceData | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void adminListOrders(status || undefined)
      .then((data) => {
        if (!cancelled) {
          setLoadError(null);
          setApiRows(data.orders);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load platform orders.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, firebaseUser, refreshTick]);

  const handleRetry = () => {
    setLoadError(null);
    setLoading(true);
    setRefreshTick((n) => n + 1);
  };

  const report = useMemo(() => {
    return buildPlatformReport({
      period: "all",
      apiOrders: apiRows,
      includeLocal: !firebaseUser,
    });
  }, [apiRows, firebaseUser]);

  const rows = useMemo(() => {
    if (!status) return report.orders;
    return report.orders.filter((o) => o.escrowStatus === status);
  }, [report.orders, status]);

  const handleRelease = (orderId: string) => {
    const updated = updateLocalOrderStatus(orderId, "delivered");
    if (!updated) return;
    setRefreshTick((n) => n + 1);
    toast({ title: "Escrow released", description: `Order ${orderId} marked delivered.` });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">Platform Orders</h1>
          <p className="mt-1 text-sm text-muted">
            Every order across the marketplace, escrow status, and payouts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="btn btn-secondary min-h-[42px] px-4 text-sm"
          >
            Print / Save Report
          </button>
          <button
            type="button"
            onClick={() => downloadOrdersCsv("handi-all-orders.csv", rows)}
            className="btn btn-primary min-h-[42px] px-4 text-sm"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="max-w-xs">
        <label className="field-label" htmlFor="status-filter">
          Escrow status
        </label>
        <select
          id="status-filter"
          value={status}
          onChange={(event) => setStatus(event.target.value as EscrowStatus | "")}
          className="field w-full"
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {loadError ? (
        <div className="card space-y-3 border-danger/30 bg-danger-soft p-6 text-sm text-danger">
          <p className="font-medium">Couldn&apos;t load orders</p>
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
          icon="search"
          title="No orders match this filter"
          description="Try a different status or check back later."
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b border-border bg-background text-xs font-medium text-muted">
              <tr>
                <th className="px-6 py-3">Order</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Craft</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Artisan</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={`${row.id}-${row.productId}`} className="transition-colors hover:bg-surface-muted/60">
                  <td className="tabular-nums-price px-6 py-3 font-mono text-xs text-secondary">
                    {row.id}
                  </td>
                  <td className="tabular-nums-price px-4 py-3 text-xs text-muted">
                    {formatDate(row.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={row.source === "api" ? `/admin/orders/${row.id}` : `/product/${row.productId}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {row.productTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-secondary">{row.buyerName}</td>
                  <td className="px-4 py-3 text-secondary">{row.artisanName}</td>
                  <td className="tabular-nums-price px-4 py-3 text-right font-medium text-foreground">
                    {formatPrice(row.amount, row.currency)}
                  </td>
                  <td className={cn("px-4 py-3 text-xs font-medium capitalize", statusClass(row.escrowStatus))}>
                    {row.escrowStatus.replaceAll("_", " ")}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveInvoice(invoiceFromPlatformRecord(row, "admin"))}
                        className="text-xs font-medium text-secondary hover:text-foreground hover:underline"
                      >
                        Invoice
                      </button>
                      {row.source === "local" && row.escrowStatus === "held" ? (
                        <button
                          type="button"
                          onClick={() => handleRelease(row.id)}
                          className="text-xs font-medium text-accent hover:underline"
                        >
                          Release escrow
                        </button>
                      ) : row.source === "api" ? (
                        <Link href={`/admin/orders/${row.id}`} className="text-xs font-medium text-accent hover:underline">
                          Inspect
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DocumentModal
        open={reportModalOpen}
        title="Platform Orders & Escrow Report"
        onClose={() => setReportModalOpen(false)}
      >
        <AdminReportSheet report={report} period="all" />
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
