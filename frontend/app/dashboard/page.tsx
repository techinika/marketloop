"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { User as FirebaseUser } from "firebase/auth";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { observeAuthState } from "@/lib/firebase";
import {
  deleteLocalListing,
  getLocalOrders,
  updateLocalOrderStatus,
  type LocalOrder,
} from "@/lib/localMarket";
import { fetchMyOrders, fetchSalesOrders } from "@/lib/orders";
import { fetchMyListings, updateProduct } from "@/lib/products";
import {
  buildSellerReport,
  downloadOrdersCsv,
  type ReportPeriod,
} from "@/lib/reports";
import type { DashboardOrder, Product } from "@/types";
import { cn } from "@/lib/cn";
import { RevenueBarChart } from "@/components/RevenueBarChart";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";

type DashboardTab = "overview" | "products" | "purchases";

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

function escrowLabel(status: string): { text: string; cls: string } {
  if (status === "released") return { text: "Released", cls: "text-success" };
  if (status === "refund_requested") return { text: "Refund requested", cls: "text-danger" };
  if (status === "pending_payment") return { text: "Awaiting payment", cls: "text-muted" };
  return { text: "In escrow", cls: "text-warning" };
}

export default function DashboardPage() {
  const { toast } = useToast();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [tab, setTab] = useState<DashboardTab>("overview");
  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [productSearch, setProductSearch] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [localOrders, setLocalOrders] = useState<LocalOrder[]>([]);
  const [apiListings, setApiListings] = useState<Product[] | undefined>(undefined);
  const [apiSales, setApiSales] = useState<DashboardOrder[] | undefined>(undefined);
  const [apiPurchases, setApiPurchases] = useState<DashboardOrder[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "products" || t === "purchases") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync tab query param on mount
      setTab(t);
    }
    setLocalOrders(getLocalOrders());
  }, [refreshTick]);

  useEffect(() => {
    return observeAuthState((nextUser) => setUser(nextUser));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!user) return;
    void Promise.all([
      fetchMyListings().catch(() => undefined),
      fetchSalesOrders().catch(() => undefined),
      fetchMyOrders().catch(() => [] as DashboardOrder[]),
    ]).then(([listingsData, salesData, purchasesData]) => {
      if (cancelled) return;
      setApiListings(listingsData);
      setApiSales(salesData);
      setApiPurchases(purchasesData);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const report = useMemo(() => {
    void refreshTick;
    return buildSellerReport({
      period,
      userUid: user?.uid ?? null,
      apiListings,
      apiSales,
    });
  }, [period, user, apiListings, apiSales, refreshTick]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return report.products;
    return report.products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [report.products, productSearch]);

  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextQty = Math.max(0, (product.quantityAvailable ?? 0) + delta);
    try {
      await updateProduct(product.id, { quantityAvailable: nextQty });
      setRefreshTick((n) => n + 1);
      toast({
        title: "Stock updated",
        description: `${product.title}: ${nextQty} in stock.`,
      });
    } catch (err) {
      toast({
        title: "Could not update stock",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    }
  };

  const handleToggleMto = async (product: Product) => {
    const nextAccepting = product.acceptingOrders === false;
    try {
      await updateProduct(product.id, { acceptingOrders: nextAccepting });
      setRefreshTick((n) => n + 1);
      toast({
        title: nextAccepting ? "Accepting orders" : "Orders paused",
        description: product.title,
      });
    } catch (err) {
      toast({
        title: "Could not update status",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    }
  };

  const handleRemoveProduct = async (product: Product) => {
    try {
      if (product.id.startsWith("local-")) {
        deleteLocalListing(product.id);
      } else {
        await updateProduct(product.id, { status: "removed" });
      }
      setRefreshTick((n) => n + 1);
      toast({ title: "Craft removed", description: product.title, variant: "info" });
    } catch (err) {
      toast({
        title: "Could not remove craft",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    }
  };

  const handleConfirmDelivery = (orderId: string) => {
    const updated = updateLocalOrderStatus(orderId, "delivered");
    if (!updated) return;
    setRefreshTick((n) => n + 1);
    toast({
      title: "Delivery confirmed",
      description: `Payment for ${orderId} has been released to the artisan.`,
    });
  };

  return (
    <div className="container-page py-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">
            Seller Dashboard
          </h1>
          <p className="mt-1 text-sm text-muted">
            Earnings, sales reports, and products in one calm workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab !== "purchases" && (
            <button
              type="button"
              onClick={() => downloadOrdersCsv(`handi-seller-sales-${period}.csv`, report.orders)}
              className="btn btn-secondary h-10 px-4 text-sm"
            >
              Download CSV
            </button>
          )}
          <Link href="/sell/new" className="btn btn-primary h-10 px-4 text-sm">
            + Add craft
          </Link>
        </div>
      </div>

      {/* Toolbar: Tabs + Period Filter */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted p-1">
          {(
            [
              { id: "overview", label: "Earnings & Reports" },
              { id: "products", label: `Products (${report.products.length})` },
              { id: "purchases", label: `My Purchases (${localOrders.length + apiPurchases.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
                tab === item.id
                  ? "bg-surface text-foreground shadow-soft"
                  : "text-secondary hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== "purchases" && (
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={cn(
                  "rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
                  period === opt.id
                    ? "bg-accent text-white"
                    : "text-secondary hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: EARNINGS & SALES REPORTS */}
      {tab === "overview" && (
        <div className="mt-6 space-y-8">
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Net earnings</p>
              <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {formatPrice(report.netEarningsRwf, "RWF")}
              </p>
              <p className="mt-1 text-xs text-muted">After 5% marketplace fee</p>
            </div>

            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Released payouts</p>
              <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-accent-strong">
                {formatPrice(report.releasedEarningsRwf, "RWF")}
              </p>
              <p className="mt-1 text-xs text-muted">
                <Link href="/wallet" className="hover:underline">
                  View wallet →
                </Link>
              </p>
            </div>

            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Held in escrow</p>
              <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {formatPrice(report.escrowPendingRwf, "RWF")}
              </p>
              <p className="mt-1 text-xs text-muted">Releases on delivery</p>
            </div>

            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Gross sales</p>
              <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {formatPrice(report.grossSalesRwf, "RWF")}
              </p>
              <p className="tabular-nums-price mt-1 text-xs text-muted">
                {report.ordersCount} orders · {report.unitsSold} pieces
              </p>
            </div>
          </div>

          {/* Charts: Trend + Category Breakdown */}
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            <section className="card p-6">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-foreground">Sales trend</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Gross order volume across the selected window.
                  </p>
                </div>
                <span className="tabular-nums-price text-xs text-muted">
                  Avg order {formatPrice(report.avgOrderRwf, "RWF")}
                </span>
              </div>
              <div className="mt-4">
                <RevenueBarChart buckets={report.trend} />
              </div>
            </section>

            <section className="card p-6">
              <h2 className="text-base font-semibold text-foreground">Earnings by category</h2>
              <p className="mt-0.5 text-xs text-muted">Share of gross sales by craft type.</p>
              {report.categories.length === 0 ? (
                <p className="mt-8 text-sm text-muted">No sales recorded in this period yet.</p>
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

          {/* Sales Ledger */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Sales report</h2>
                <p className="mt-0.5 text-xs text-muted">
                  Every order with platform fee (5%) and net artisan payout.
                </p>
              </div>
              <span className="tabular-nums-price text-xs text-muted">
                Fees total: {formatPrice(report.platformFeesRwf, "RWF")}
              </span>
            </div>

            {report.orders.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted">
                No sales in this timeframe yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                    <tr>
                      <th className="px-6 py-3">Order</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Craft</th>
                      <th className="px-4 py-3">Buyer</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Gross</th>
                      <th className="px-4 py-3 text-right">Net Payout</th>
                      <th className="px-6 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {report.orders.map((order) => {
                      const statusMeta = escrowLabel(order.escrowStatus);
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
                          <td className="px-4 py-3 text-secondary">{order.buyerName}</td>
                          <td className="tabular-nums-price px-4 py-3 text-right text-secondary">
                            {order.quantity}
                          </td>
                          <td className="tabular-nums-price px-4 py-3 text-right text-secondary">
                            {formatPrice(order.amount, order.currency)}
                          </td>
                          <td className="tabular-nums-price px-4 py-3 text-right font-medium text-foreground">
                            {formatPrice(order.sellerNet, order.currency)}
                          </td>
                          <td className={cn("px-6 py-3 text-xs font-medium", statusMeta.cls)}>
                            {statusMeta.text}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Compact Products Summary */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Top products</h2>
                <p className="mt-0.5 text-xs text-muted">Performance and quick stock controls.</p>
              </div>
              <button
                type="button"
                onClick={() => setTab("products")}
                className="text-xs font-medium text-accent hover:underline"
              >
                Manage all products →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                  <tr>
                    <th className="px-6 py-3">Craft</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-right">Units Sold</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-6 py-3">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.products.slice(0, 5).map((p) => (
                    <tr key={p.id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="px-6 py-3">
                        <Link href={`/product/${p.id}`} className="font-medium text-foreground hover:underline">
                          {p.title}
                        </Link>
                        <p className="text-xs text-muted">{p.category}</p>
                      </td>
                      <td className="tabular-nums-price px-4 py-3 text-right text-secondary">
                        {formatPrice(p.priceAmount, p.priceCurrency)}
                      </td>
                      <td className="tabular-nums-price px-4 py-3 text-right text-secondary">
                        {p.unitsSold}
                      </td>
                      <td className="tabular-nums-price px-4 py-3 text-right font-medium text-foreground">
                        {formatPrice(p.revenueRwf, "RWF")}
                      </td>
                      <td className="px-6 py-3 text-xs text-secondary">
                        {p.productType === "made_to_order"
                          ? p.acceptingOrders === false
                            ? "Orders paused"
                            : `Made to order · ${p.productionTimeDays || 7}d`
                          : `${p.quantityAvailable ?? 0} in stock`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: PRODUCTS INVENTORY & PERFORMANCE */}
      {tab === "products" && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Search your products by title or category..."
              className="field w-full sm:max-w-sm"
            />
            <Link href="/sell/my-listings" className="text-xs font-medium text-accent hover:underline">
              Open full listings page →
            </Link>
          </div>

          {filteredProducts.length === 0 ? (
            <EmptyState
              icon="package"
              title="No products match"
              description="Publish a handmade craft or clear your search filter."
            >
              <Link href="/sell/new" className="btn btn-primary">
                Add craft
              </Link>
            </EmptyState>
          ) : (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                  <tr>
                    <th className="px-6 py-3">Craft</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-right">Sold</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3">Inventory / Status</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredProducts.map((p) => {
                    const isRts = p.productType === "ready_to_ship";
                    return (
                      <tr key={p.id} className="transition-colors hover:bg-surface-muted/60">
                        <td className="px-6 py-3.5">
                          <div className="flex items-center gap-3">
                            {p.images[0] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={mediaUrl(p.images[0])}
                                alt={p.title}
                                className="h-11 w-14 shrink-0 rounded-lg border border-border object-cover"
                              />
                            ) : (
                              <div className="h-11 w-14 shrink-0 rounded-lg bg-surface-muted" />
                            )}
                            <div className="min-w-0">
                              <Link
                                href={`/product/${p.id}`}
                                className="block truncate font-medium text-foreground hover:underline"
                              >
                                {p.title}
                              </Link>
                              <p className="text-xs text-muted">
                                {p.category}
                                {p.region ? ` · ${p.region}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                          {formatPrice(p.priceAmount, p.priceCurrency)}
                        </td>
                        <td className="tabular-nums-price px-4 py-3.5 text-right text-secondary">
                          {p.unitsSold}
                        </td>
                        <td className="tabular-nums-price px-4 py-3.5 text-right font-medium text-foreground">
                          {formatPrice(p.revenueRwf, "RWF")}
                        </td>
                        <td className="px-4 py-3.5">
                          {isRts ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(p, -1)}
                                className="flex size-7 items-center justify-center rounded border border-border text-xs hover:bg-surface-muted"
                                aria-label="Decrease stock"
                              >
                                −
                              </button>
                              <span className="tabular-nums-price w-16 text-center text-xs text-foreground">
                                {p.quantityAvailable ?? 0} left
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(p, 1)}
                                className="flex size-7 items-center justify-center rounded border border-border text-xs hover:bg-surface-muted"
                                aria-label="Increase stock"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleMto(p)}
                              className="text-xs font-medium text-accent hover:underline"
                            >
                              {p.acceptingOrders === false ? "Paused · Resume" : "Accepting · Pause"}
                            </button>
                          )}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-3 text-xs">
                            <Link href={`/product/${p.id}`} className="font-medium text-secondary hover:text-foreground">
                              View
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleRemoveProduct(p)}
                              className="font-medium text-danger hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MY PURCHASES */}
      {tab === "purchases" && (
        <div className="mt-6">
          {localOrders.length === 0 && apiPurchases.length === 0 ? (
            <EmptyState
              icon="inbox"
              title="No purchases yet"
              description="Any craft you order through your bag will appear here for tracking and delivery confirmation."
            >
              <Link href="/explore" className="btn btn-primary">
                Discover crafts
              </Link>
            </EmptyState>
          ) : (
            <ul className="space-y-4">
              {localOrders.map((order) => (
                <li key={order.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
                    <div>
                      <p className="text-xs text-muted">
                        {order.id} · {formatDate(order.createdAt)} ·{" "}
                        {order.paymentMethod === "momo" ? "Mobile Money" : "Card"}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-foreground">
                        {order.status === "delivered"
                          ? "Delivered · Payment released"
                          : order.status === "in_production"
                            ? "Being crafted · Held in escrow"
                            : "Confirmed · Held in escrow"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="tabular-nums-price text-base font-semibold text-foreground">
                        {formatPrice(order.total, order.currency)}
                      </p>
                      <p className="text-xs text-muted">{order.deliveryAddress}</p>
                    </div>
                  </div>

                  <ul className="mt-3.5 space-y-2.5">
                    {order.items.map((item, i) => (
                      <li key={`${item.productId}-${i}`} className="flex items-center gap-3">
                        {item.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl(item.image)}
                            alt={item.title}
                            className="h-11 w-14 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : (
                          <div className="h-11 w-14 shrink-0 rounded-lg bg-surface-muted" />
                        )}
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/product/${item.productId}`}
                            className="block truncate text-sm font-medium text-foreground hover:underline"
                          >
                            {item.title}
                          </Link>
                          <p className="text-xs text-muted">
                            Qty {item.quantity}
                            {item.note ? ` · Note: ${item.note}` : ""}
                          </p>
                        </div>
                        <span className="tabular-nums-price text-sm text-secondary">
                          {formatPrice(item.priceAmount * item.quantity, item.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.status !== "delivered" && (
                    <div className="mt-4 flex justify-end border-t border-border pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleConfirmDelivery(order.id)}
                        className="btn btn-secondary h-9 px-4 text-xs"
                      >
                        Confirm delivery & release payment
                      </button>
                    </div>
                  )}
                </li>
              ))}

              {apiPurchases.map((order) => (
                <li key={order.id} className="card p-5">
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex items-center justify-between gap-4 hover:opacity-80"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {order.product?.title ?? "Handcraft order"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatDate(order.createdAt)} · {order.escrowStatus}
                      </p>
                    </div>
                    <p className="tabular-nums-price shrink-0 text-sm font-semibold text-foreground">
                      {formatPrice(order.totalPaid, order.currency)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
