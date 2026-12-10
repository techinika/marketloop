"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { stripHtml } from "@/lib/html";
import { useSession } from "@/components/SessionContext";
import {
  deleteLocalListing,
  getLocalOrders,
  getLocalStorefrontProfile,
  updateLocalListing,
  updateLocalOrderStatus,
  type LocalOrder,
} from "@/lib/localMarket";
import { fetchMyOrders, fetchSalesOrders } from "@/lib/orders";
import { fetchArtisanProfile, fetchMyListings, updateProduct } from "@/lib/products";
import {
  buildSellerReport,
  downloadOrdersCsv,
  type ReportPeriod,
} from "@/lib/reports";
import {
  invoiceFromLocalOrder,
  invoiceFromPlatformRecord,
  type InvoiceData,
} from "@/lib/invoices";
import { DocumentModal } from "@/components/documents/DocumentModal";
import { InvoiceSheet } from "@/components/documents/InvoiceDocument";
import { SellerReportSheet } from "@/components/documents/SellerReportDocument";
import type { DashboardOrder, Product } from "@/types";
import { cn } from "@/lib/cn";
import { EditProductModal } from "@/components/EditProductModal";
import { EmptyState } from "@/components/ui/EmptyState";
import { RichText } from "@/components/ui/RichText";
import { SafeImage } from "@/components/ui/SafeImage";
import { useToast } from "@/components/ui/Toast";

const RevenueBarChart = dynamic(
  () => import("@/components/RevenueBarChart").then((m) => m.RevenueBarChart),
  { ssr: false, loading: () => <div className="skeleton h-40 w-full rounded-xl" /> },
);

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
  if (status === "refunded") return { text: "Refunded", cls: "text-muted" };
  if (status === "failed") return { text: "Payment failed", cls: "text-danger" };
  if (status === "pending_payment") return { text: "Awaiting payment", cls: "text-muted" };
  return { text: "In escrow", cls: "text-warning" };
}

function DashboardInner() {
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, firebaseUser } = useSession();

  const tabParam = searchParams.get("tab");
  const tab: DashboardTab =
    tabParam === "products" ? "products" : tabParam === "purchases" ? "purchases" : "overview";

  const [period, setPeriod] = useState<ReportPeriod>("30d");
  const [productSearch, setProductSearch] = useState("");
  const [inventoryFilter, setInventoryFilter] = useState<string>("all");
  const [refreshTick, setRefreshTick] = useState(0);

  const [localOrders, setLocalOrders] = useState<LocalOrder[]>([]);
  const [apiListings, setApiListings] = useState<Product[] | undefined>(undefined);
  const [apiSales, setApiSales] = useState<DashboardOrder[] | undefined>(undefined);
  const [apiPurchases, setApiPurchases] = useState<DashboardOrder[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [storefrontBrand, setStorefrontBrand] = useState<{
    name: string;
    storeName: string;
    logoUrl?: string | null;
    region?: string | null;
  } | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<InvoiceData | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync local orders and storefront profile
    setLocalOrders(firebaseUser ? [] : getLocalOrders());
    const localProfile = getLocalStorefrontProfile();
    if (localProfile) {
      setStorefrontBrand({
        name: localProfile.artisanName?.trim() || user?.name || "Artisan",
        storeName:
          localProfile.storeName?.trim() ||
          localProfile.artisanName?.trim() ||
          user?.name ||
          "Your Craft Studio",
        logoUrl: localProfile.logoUrl ?? user?.photoUrl ?? null,
        region: localProfile.storeRegion ?? null,
      });
    }
  }, [refreshTick, user, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void Promise.all([
      fetchMyListings(),
      fetchSalesOrders(),
      fetchMyOrders(),
      fetchArtisanProfile(firebaseUser.uid).catch(() => null),
    ])
      .then(([listingsData, salesData, purchasesData, profileData]) => {
        if (cancelled) return;
        setLoadError(null);
        setApiListings(listingsData);
        setApiSales(salesData);
        setApiPurchases(purchasesData);
        if (profileData?.artisan) {
          const a = profileData.artisan;
          const localProfile = getLocalStorefrontProfile();
          setStorefrontBrand({
            name: localProfile?.artisanName?.trim() || a.name,
            storeName: a.storeName?.trim() || localProfile?.storeName?.trim() || a.name,
            logoUrl: a.photoUrl ?? localProfile?.logoUrl ?? null,
            region: a.storeRegion ?? localProfile?.storeRegion ?? null,
          });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Could not load studio data.");
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, refreshTick]);

  const switchTab = (nextTab: DashboardTab) => {
    if (nextTab === "overview") router.push("/dashboard");
    else router.push(`/dashboard?tab=${nextTab}`);
  };

  const resolvedSellerBrand = useMemo(
    () => ({
      name: storefrontBrand?.name ?? user?.name ?? "Artisan",
      storeName: storefrontBrand?.storeName ?? user?.name ?? "Your Craft Studio",
      logoUrl: storefrontBrand?.logoUrl ?? user?.photoUrl ?? null,
      region: storefrontBrand?.region ?? null,
    }),
    [storefrontBrand, user],
  );

  const report = useMemo(() => {
    void refreshTick;
    return buildSellerReport({
      period,
      userUid: user?.uid ?? null,
      includeLocal: !firebaseUser,
      sellerBrand: resolvedSellerBrand,
      apiListings,
      apiSales,
    });
  }, [period, user, firebaseUser, resolvedSellerBrand, apiListings, apiSales, refreshTick]);

  const skuOptions = useMemo(() => {
    const skus = new Set<string>();
    for (const p of report.products) {
      const s = p.sku?.trim();
      if (s) skus.add(s);
    }
    return Array.from(skus).sort((a, b) => a.localeCompare(b));
  }, [report.products]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return report.products.filter((p) => {
      const skuVal = (p.sku ?? "").trim();
      if (inventoryFilter === "has_sku" && !skuVal) return false;
      if (inventoryFilter === "missing_sku" && skuVal) return false;
      if (inventoryFilter.startsWith("sku:") && skuVal !== inventoryFilter.slice(4)) return false;

      if (!q) return true;
      if (inventoryFilter === "sku_only") {
        return skuVal.toLowerCase().includes(q);
      }
      if (inventoryFilter === "title_only") {
        return p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      }
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        skuVal.toLowerCase().includes(q)
      );
    });
  }, [report.products, productSearch, inventoryFilter]);

  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextQty = Math.max(0, (product.quantityAvailable ?? 0) + delta);
    try {
      if (product.id.startsWith("local-")) {
        updateLocalListing(product.id, { quantityAvailable: nextQty });
      } else {
        await updateProduct(product.id, { quantityAvailable: nextQty });
      }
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
      if (product.id.startsWith("local-")) {
        updateLocalListing(product.id, { acceptingOrders: nextAccepting });
      } else {
        await updateProduct(product.id, { acceptingOrders: nextAccepting });
      }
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">
            {tab === "products"
              ? "Products & Stock"
              : tab === "purchases"
                ? "My Purchases"
                : "Earnings & Reports"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {tab === "products"
              ? "Update inventory counts, manage availability, or add new crafts."
              : tab === "purchases"
                ? "Track your orders and confirm delivery to release artisan payouts."
                : "Net earnings, escrow payouts, and real-time sales performance."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === "overview" && (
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
          )}
          {tab === "overview" && (
            <button
              type="button"
              onClick={() => setReportModalOpen(true)}
              className="btn btn-secondary min-h-[42px] px-4 text-sm"
            >
              Print / Save Report
            </button>
          )}
          {tab !== "purchases" && (
            <button
              type="button"
              onClick={() => downloadOrdersCsv(`handi-seller-sales-${period}.csv`, report.orders)}
              className="btn btn-secondary min-h-[42px] px-4 text-sm whitespace-nowrap"
            >
              Export CSV
            </button>
          )}
          {tab !== "purchases" && (
            <Link
              href={`/artisan/${user?.uid ?? "local-studio"}`}
              className="btn btn-secondary min-h-[42px] px-4 text-sm whitespace-nowrap"
            >
              Public portfolio →
            </Link>
          )}
          <Link href="/sell/new" className="btn btn-primary min-h-[42px] px-4 text-sm whitespace-nowrap">
            + Add craft
          </Link>
        </div>
      </div>

      {firebaseUser && loadError && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoadError(null);
              setRefreshTick((n) => n + 1);
            }}
            className="btn btn-secondary min-h-[36px] px-3 text-xs"
          >
            Retry
          </button>
        </div>
      )}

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
              <p className="mt-1 text-xs text-muted">
                After 5% marketplace fee
                {report.netEarningsUsd > 0 ? ` · incl. ${formatPrice(report.netEarningsUsd, "USD")}` : ""}
              </p>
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
                {report.releasedEarningsUsd > 0 ? ` · ${formatPrice(report.releasedEarningsUsd, "USD")}` : ""}
              </p>
            </div>

            <div className="card p-5">
              <p className="text-xs font-medium text-muted">Held in escrow</p>
              <p className="tabular-nums-price mt-2 text-2xl font-semibold tracking-tight text-foreground">
                {formatPrice(report.escrowPendingRwf, "RWF")}
              </p>
              <p className="mt-1 text-xs text-muted">
                Releases on delivery
                {report.escrowPendingUsd > 0 ? ` · ${formatPrice(report.escrowPendingUsd, "USD")}` : ""}
              </p>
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
              <>
                <ul className="divide-y divide-border md:hidden">
                  {report.orders.map((order) => {
                    const statusMeta = escrowLabel(order.escrowStatus);
                    return (
                      <li key={`m-${order.id}-${order.productId}`} className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/product/${order.productId}`}
                              className="block truncate text-sm font-medium text-foreground hover:underline"
                            >
                              {order.productTitle}
                            </Link>
                            <p className="mt-0.5 text-xs text-muted">
                              {order.buyerName} · Qty {order.quantity} · {formatDate(order.createdAt)}
                            </p>
                          </div>
                          <span className={cn("shrink-0 text-xs font-medium", statusMeta.cls)}>
                            {statusMeta.text}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-muted">{order.id}</span>
                          <div className="flex items-center gap-3">
                            <span className="tabular-nums-price font-semibold text-foreground">
                              Net {formatPrice(order.sellerNet, order.currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setActiveInvoice(
                                  invoiceFromPlatformRecord(order, "seller", resolvedSellerBrand),
                                )
                              }
                              className="font-medium text-accent hover:underline"
                            >
                              Invoice
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                      <tr>
                        <th className="px-6 py-3">Order</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Craft</th>
                        <th className="px-4 py-3">Buyer</th>
                        <th className="px-4 py-3 text-right">Qty</th>
                        <th className="px-4 py-3 text-right">Gross</th>
                        <th className="px-4 py-3 text-right">Net Payout</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-6 py-3 text-right">Invoice</th>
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
                            <td className={cn("px-4 py-3 text-xs font-medium", statusMeta.cls)}>
                              {statusMeta.text}
                            </td>
                            <td className="px-6 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveInvoice(
                                    invoiceFromPlatformRecord(order, "seller", resolvedSellerBrand),
                                  )
                                }
                                className="text-xs font-medium text-accent hover:underline"
                              >
                                Invoice
                              </button>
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

          {/* Compact Products Summary */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Top products</h2>
                <p className="mt-0.5 text-xs text-muted">Performance and quick stock controls.</p>
              </div>
              <button
                type="button"
                onClick={() => switchTab("products")}
                className="text-xs font-medium text-accent hover:underline"
              >
                Manage all products →
              </button>
            </div>
            <ul className="divide-y divide-border md:hidden">
              {report.products.slice(0, 5).map((p) => (
                <li key={`mp-${p.id}`} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <Link href={`/product/${p.id}`} className="block truncate text-sm font-medium text-foreground hover:underline">
                      {p.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {p.category} · {p.unitsSold} sold
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tabular-nums-price text-sm font-semibold text-foreground">
                      {formatPrice(p.revenueRwf, "RWF")}
                    </p>
                    <p className="text-xs text-muted">
                      {p.productType === "made_to_order"
                        ? p.acceptingOrders === false
                          ? "Paused"
                          : `~${p.productionTimeDays || 7}d`
                        : `${p.quantityAvailable ?? 0} left`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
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
            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-1 sm:flex-row sm:items-center">
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={
                  inventoryFilter === "sku_only"
                    ? "Enter SKU or barcode..."
                    : "Search your crafts by title, category, or SKU..."
                }
                aria-label="Search inventory products"
                className="field w-full sm:max-w-sm"
              />
              <select
                aria-label="Filter products by SKU or barcode"
                value={inventoryFilter}
                onChange={(e) => setInventoryFilter(e.target.value)}
                className="field w-full shrink-0 sm:w-56"
              >
                <option value="all">Filter: All fields</option>
                <option value="sku_only">Search by SKU / Barcode only</option>
                <option value="title_only">Search by Title &amp; Category</option>
                <option value="has_sku">With SKU / Barcode assigned</option>
                <option value="missing_sku">Missing SKU / Barcode</option>
                {skuOptions.length > 0 && (
                  <optgroup label="Exact SKU / Barcode">
                    {skuOptions.map((code) => (
                      <option key={code} value={`sku:${code}`}>
                        SKU: {code}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
            <div className="flex items-center gap-3">
              {(productSearch.trim() !== "" || inventoryFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setProductSearch("");
                    setInventoryFilter("all");
                  }}
                  className="text-xs font-medium text-accent-strong hover:underline whitespace-nowrap shrink-0"
                >
                  Clear filter
                </button>
              )}
              <span className="tabular-nums-price text-xs text-muted whitespace-nowrap shrink-0">
                {filteredProducts.length} {filteredProducts.length === 1 ? "craft" : "crafts"}
              </span>
            </div>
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
            <>
              {/* Mobile stacked cards */}
              <ul className="space-y-3 md:hidden">
                {filteredProducts.map((p) => {
                  const isRts = p.productType === "ready_to_ship";
                  const thumb = p.images[0] ? mediaUrl(p.images[0]) : null;
                  return (
                    <li key={`mp-card-${p.id}`} className="card space-y-3 p-4">
                      <div className="flex items-start gap-3">
                        <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted">
                          <SafeImage
                            src={thumb}
                            alt={p.title}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/product/${p.id}`}
                            className="block truncate text-sm font-semibold text-foreground hover:underline"
                          >
                            {p.title}
                          </Link>
                          <p className="text-xs text-muted">
                            {p.category}
                            {p.region ? ` · ${p.region}` : ""}
                          </p>
                          {p.sku && (
                            <p className="mt-0.5 font-mono text-[11px] uppercase text-secondary">
                              SKU {p.sku}
                            </p>
                          )}
                          <p className="tabular-nums-price mt-1 text-xs font-medium text-foreground">
                            {formatPrice(p.priceAmount, p.priceCurrency)} · {p.unitsSold} sold
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                        {isRts ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={(p.quantityAvailable ?? 0) <= 0}
                              onClick={() => handleAdjustStock(p, -1)}
                              className="flex size-10 items-center justify-center rounded-lg border border-border text-sm hover:bg-surface-muted disabled:opacity-40"
                              aria-label="Decrease stock"
                            >
                              −
                            </button>
                            <span className="tabular-nums-price w-14 text-center text-xs text-foreground">
                              {p.quantityAvailable ?? 0} left
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAdjustStock(p, 1)}
                              className="flex size-10 items-center justify-center rounded-lg border border-border text-sm hover:bg-surface-muted"
                              aria-label="Increase stock"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleMto(p)}
                            className="min-h-[40px] rounded-lg border border-border px-3 text-xs font-medium text-accent hover:bg-surface-muted"
                          >
                            {p.acceptingOrders === false ? "Paused · Resume" : "Accepting · Pause"}
                          </button>
                        )}

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingProduct(p)}
                            className="btn btn-secondary min-h-[40px] px-3 text-xs"
                          >
                            Edit
                          </button>
                          {p.isBiddingEnabled && p.status === "active" && (
                            <Link
                              href={`/sell/my-listings/${p.id}/bids`}
                              className="btn btn-secondary min-h-[40px] px-3 text-xs"
                            >
                              Offers
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveProduct(p)}
                            className="btn btn-danger-ghost min-h-[40px] px-3 text-xs"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table */}
              <div className="card hidden overflow-x-auto md:block">
                <table className="w-full min-w-[880px] text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs font-medium text-muted">
                    <tr>
                      <th className="px-6 py-3">Craft</th>
                      <th className="px-4 py-3">SKU / Barcode</th>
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
                      const thumb = p.images[0] ? mediaUrl(p.images[0]) : null;
                      return (
                        <tr key={p.id} className="transition-colors hover:bg-surface-muted/60">
                          <td className="px-6 py-3.5">
                            <div className="flex items-center gap-3">
                              <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted">
                                <SafeImage
                                  src={thumb}
                                  alt={p.title}
                                  fill
                                  sizes="56px"
                                  className="object-cover"
                                />
                              </div>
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
                          <td className="px-4 py-3.5 font-mono text-xs text-secondary">
                            {p.sku ? p.sku : <span className="text-muted">—</span>}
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
                                  disabled={(p.quantityAvailable ?? 0) <= 0}
                                  onClick={() => handleAdjustStock(p, -1)}
                                  className="flex size-8 items-center justify-center rounded border border-border text-xs hover:bg-surface-muted disabled:opacity-40"
                                  aria-label="Decrease stock"
                                >
                                  −
                                </button>
                                <span className="tabular-nums-price w-14 text-center text-xs text-foreground">
                                  {p.quantityAvailable ?? 0} left
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAdjustStock(p, 1)}
                                  className="flex size-8 items-center justify-center rounded border border-border text-xs hover:bg-surface-muted"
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
                              <button
                                type="button"
                                onClick={() => setEditingProduct(p)}
                                className="font-medium text-accent hover:underline"
                              >
                                Edit
                              </button>
                              {p.isBiddingEnabled && p.status === "active" && (
                                <Link
                                  href={`/sell/my-listings/${p.id}/bids`}
                                  className="font-medium text-accent hover:underline"
                                >
                                  Offers
                                </Link>
                              )}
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
            </>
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
                    {order.items.map((item, i) => {
                      const itemSrc = item.image ? mediaUrl(item.image) : null;
                      const creatorLabel = item.storeName || item.artisanName || order.storeName || order.artisanName;
                      const creatorId = item.artisanId || order.artisanId;
                      return (
                        <li key={`${item.productId}-${i}`} className="flex items-center gap-3">
                          <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted">
                            <SafeImage
                              src={itemSrc}
                              alt={item.title}
                              fill
                              sizes="56px"
                              className="object-cover"
                            />
                          </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/product/${item.productId}`}
                            className="block truncate text-sm font-medium text-foreground hover:underline"
                          >
                            {item.title}
                          </Link>
                          <p className="text-xs text-muted">
                            {creatorLabel ? (
                              <>
                                By{" "}
                                <Link
                                  href={`/artisan/${creatorId}`}
                                  className="font-medium text-secondary hover:text-foreground hover:underline"
                                >
                                  {creatorLabel}
                                </Link>
                                {" · "}
                              </>
                            ) : null}
                            {item.sku ? (
                              <>
                                <span className="font-mono">SKU {item.sku}</span>
                                {" · "}
                              </>
                            ) : null}
                            Qty {item.quantity}
                            {item.note && stripHtml(item.note) ? ` · Note: ${stripHtml(item.note)}` : ""}
                          </p>
                        </div>
                          <span className="tabular-nums-price text-sm text-secondary">
                            {formatPrice(item.priceAmount * item.quantity, item.currency)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {order.deliveryInstructions && stripHtml(order.deliveryInstructions) && (
                    <div className="mt-3.5 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs">
                      <p className="font-medium text-secondary">Delivery instructions</p>
                      <RichText
                        html={order.deliveryInstructions}
                        className="mt-1 text-xs leading-5 text-foreground"
                      />
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3.5">
                    <button
                      type="button"
                      onClick={() => setActiveInvoice(invoiceFromLocalOrder(order, "buyer"))}
                      className="btn btn-secondary h-9 px-4 text-xs"
                    >
                      Invoice
                    </button>
                    {order.status !== "delivered" && (
                      <button
                        type="button"
                        onClick={() => handleConfirmDelivery(order.id)}
                        className="btn btn-primary h-9 px-4 text-xs"
                      >
                        Confirm delivery & release payment
                      </button>
                    )}
                  </div>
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
                        {formatDate(order.createdAt)} · {order.escrowStatus.replaceAll("_", " ")}
                        {order.deliveryAddress ? ` · ${order.deliveryAddress}` : ""}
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

      <DocumentModal
        open={reportModalOpen}
        title="Studio Earnings & Sales Report"
        onClose={() => setReportModalOpen(false)}
      >
        <SellerReportSheet
          report={report}
          period={period}
          sellerBrand={{
            storeName: resolvedSellerBrand.storeName,
            artisanName: resolvedSellerBrand.name,
            logoUrl: resolvedSellerBrand.logoUrl,
            region: resolvedSellerBrand.region,
          }}
        />
      </DocumentModal>

      <DocumentModal
        open={Boolean(activeInvoice)}
        title={activeInvoice ? `Invoice · ${activeInvoice.invoiceNumber}` : "Invoice"}
        onClose={() => setActiveInvoice(null)}
      >
        {activeInvoice && <InvoiceSheet invoice={activeInvoice} />}
      </DocumentModal>

      <EditProductModal
        product={editingProduct}
        onClose={() => setEditingProduct(null)}
        onSaved={(updated) => {
          setApiListings((prev) =>
            prev ? prev.map((item) => (item.id === updated.id ? updated : item)) : prev,
          );
          setRefreshTick((n) => n + 1);
        }}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 py-6">
          <div className="skeleton h-8 w-48 rounded-lg" />
          <div className="skeleton h-40 w-full rounded-xl" />
        </div>
      }
    >
      <DashboardInner />
    </Suspense>
  );
}
