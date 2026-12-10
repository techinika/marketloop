import { stripHtml } from "@/lib/html";
import {
  getLocalListings,
  getLocalOrders,
  getLocalStorefrontProfile,
  type LocalOrder,
} from "@/lib/localMarket";
import type {
  AdminOrderRow,
  AdminStats,
  AdminUserRow,
  Currency,
  DashboardOrder,
  EscrowStatus,
  Product,
} from "@/types";

export type ReportPeriod = "7d" | "30d" | "all";

export interface PlatformOrderRecord {
  id: string;
  createdAt: string;
  productId: string;
  productTitle: string;
  productImage?: string | null;
  category: string;
  artisanId: string;
  artisanName: string;
  storeName: string;
  artisanLogo?: string | null;
  artisanRegion?: string | null;
  buyerName: string;
  buyerPhone?: string | null;
  deliveryAddress?: string | null;
  deliveryInstructions?: string | null;
  quantity: number;
  amount: number;
  deliveryFee: number;
  totalPaid: number;
  currency: Currency;
  platformFee: number;
  sellerNet: number;
  paymentMethod: "momo" | "card";
  escrowStatus: EscrowStatus;
  note?: string;
  source: "local" | "api";
}

export interface CategoryBreakdown {
  category: string;
  orders: number;
  units: number;
  gmvRwf: number;
  sharePct: number;
}

export interface ArtisanPerformance {
  uid: string;
  name: string;
  storeName: string;
  photoUrl: string | null;
  region: string;
  verified: boolean;
  activeListings: number;
  ordersCount: number;
  grossRwf: number;
  feeRwf: number;
  netRwf: number;
  rating: number | null;
}

export interface TrendBucket {
  label: string;
  gmvRwf: number;
  orders: number;
}

export interface PlatformReport {
  totalGmvRwf: number;
  totalGmvUsd: number;
  platformFeesRwf: number;
  escrowHeldRwf: number;
  releasedRwf: number;
  totalOrders: number;
  totalUnits: number;
  activeListingsCount: number;
  totalArtisansCount: number;
  fulfillmentRatePct: number;
  needsAttentionCount: number;
  orders: PlatformOrderRecord[];
  categories: CategoryBreakdown[];
  artisans: ArtisanPerformance[];
  trend: TrendBucket[];
}

export interface SellerReport {
  grossSalesRwf: number;
  netEarningsRwf: number;
  platformFeesRwf: number;
  releasedEarningsRwf: number;
  escrowPendingRwf: number;
  grossSalesUsd: number;
  netEarningsUsd: number;
  releasedEarningsUsd: number;
  escrowPendingUsd: number;
  ordersCount: number;
  unitsSold: number;
  avgOrderRwf: number;
  products: Array<
    Product & {
      unitsSold: number;
      revenueRwf: number;
    }
  >;
  orders: PlatformOrderRecord[];
  categories: CategoryBreakdown[];
  trend: TrendBucket[];
}

const PLATFORM_FEE_RATE = 0.05;
const USD_TO_RWF = 1350;

function toRwf(amount: number, currency: Currency): number {
  return currency === "USD" ? Math.round(amount * USD_TO_RWF) : amount;
}

function normalizeEscrowStatus(status: string | undefined): EscrowStatus {
  if (
    status === "pending_payment" ||
    status === "held" ||
    status === "released" ||
    status === "refunded" ||
    status === "refund_requested" ||
    status === "failed"
  ) {
    return status;
  }
  return "held";
}

function isCountedInRevenue(status: EscrowStatus): boolean {
  return status !== "refunded" && status !== "failed";
}

function isWithinPeriod(iso: string, period: ReportPeriod, nowMs: number): boolean {
  if (period === "all") return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return true;
  const days = period === "7d" ? 7 : 30;
  return nowMs - ts <= days * 86_400_000;
}

function localOrdersToRecords(orders: LocalOrder[], catalog: Product[]): PlatformOrderRecord[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const profile = getLocalStorefrontProfile();
  const records: PlatformOrderRecord[] = [];
  for (const order of orders) {
    const cleanInstructions = order.deliveryInstructions
      ? stripHtml(order.deliveryInstructions) || null
      : null;
    for (const item of order.items) {
      const prod = byId.get(item.productId);
      const amount = item.priceAmount * item.quantity;
      const fee = Math.round(amount * PLATFORM_FEE_RATE);
      const artisanId = item.artisanId ?? order.artisanId ?? prod?.artisanId ?? "local-studio";
      const storeName =
        item.storeName ??
        order.storeName ??
        (artisanId === "local-studio" ? profile?.storeName?.trim() : undefined) ??
        item.artisanName ??
        order.artisanName ??
        profile?.artisanName ??
        "Artisan Studio";
      const artisanName =
        item.artisanName ??
        order.artisanName ??
        profile?.artisanName ??
        storeName;
      const artisanLogo =
        item.artisanLogo ??
        order.artisanLogo ??
        (artisanId === "local-studio" ? profile?.logoUrl ?? null : null);
      const artisanRegion =
        item.artisanRegion ??
        order.artisanRegion ??
        prod?.region ??
        profile?.storeRegion ??
        null;
      const cleanNote = item.note ? stripHtml(item.note) || undefined : undefined;

      records.push({
        id: order.id,
        createdAt: order.createdAt,
        productId: item.productId,
        productTitle: item.title,
        productImage: item.image,
        category: prod?.category ?? "Handcrafts",
        artisanId,
        artisanName,
        storeName,
        artisanLogo,
        artisanRegion,
        buyerName: order.buyerName,
        buyerPhone: order.buyerPhone,
        deliveryAddress: order.deliveryAddress,
        deliveryInstructions: cleanInstructions,
        quantity: item.quantity,
        amount,
        deliveryFee: order.items.length === 1 ? order.deliveryFee : 0,
        totalPaid: order.items.length === 1 ? order.total : amount,
        currency: item.currency,
        platformFee: fee,
        sellerNet: amount - fee,
        paymentMethod: order.paymentMethod,
        escrowStatus: order.status === "delivered" ? "released" : "held",
        note: cleanNote,
        source: "local",
      });
    }
  }
  return records;
}

function apiOrdersToRecords(
  orders: DashboardOrder[],
  catalog: Product[],
  sellerFallback?: {
    name: string;
    storeName: string;
    logoUrl?: string | null;
    region?: string | null;
  },
): PlatformOrderRecord[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return orders.map((o) => {
    const prod = byId.get(o.productId);
    const currency: Currency = o.currency === "USD" ? "USD" : "RWF";
    const fee = Math.round(o.agreedAmount * PLATFORM_FEE_RATE);
    const escrowStatus = normalizeEscrowStatus(o.escrowStatus);
    const cleanInstructions = o.deliveryInstructions
      ? stripHtml(o.deliveryInstructions) || null
      : null;
    const cleanNote = o.customRequestNote
      ? stripHtml(o.customRequestNote) || undefined
      : undefined;
    return {
      id: o.id,
      createdAt: o.createdAt,
      productId: o.productId,
      productTitle: o.product?.title ?? prod?.title ?? "Handcraft piece",
      productImage: o.product?.images?.[0] ?? prod?.images?.[0] ?? null,
      category: prod?.category ?? "Handcrafts",
      artisanId: o.artisanId,
      artisanName: sellerFallback?.name ?? o.product?.artisanName ?? prod?.artisanName ?? "Artisan",
      storeName:
        sellerFallback?.storeName ??
        o.product?.artisanStoreName ??
        prod?.artisanStoreName ??
        sellerFallback?.name ??
        o.product?.artisanName ??
        "Artisan Studio",
      artisanLogo: sellerFallback?.logoUrl ?? null,
      artisanRegion: sellerFallback?.region ?? prod?.region ?? null,
      buyerName: o.buyer?.name ?? "Customer",
      buyerPhone: o.buyerPhoneNumber ?? null,
      deliveryAddress: o.deliveryAddress ?? null,
      deliveryInstructions: cleanInstructions,
      quantity: o.quantity ?? 1,
      amount: o.agreedAmount,
      deliveryFee: o.deliveryFee ?? 0,
      totalPaid: o.totalPaid ?? o.agreedAmount + (o.deliveryFee ?? 0),
      currency,
      platformFee: fee,
      sellerNet: o.agreedAmount - fee,
      paymentMethod: o.paymentProvider === "pesapal" ? "card" : "momo",
      escrowStatus,
      note: cleanNote,
      source: "api",
    };
  });
}

function buildCategoryBreakdown(records: PlatformOrderRecord[]): CategoryBreakdown[] {
  const map = new Map<string, { orders: number; units: number; gmvRwf: number }>();
  let totalRwf = 0;
  for (const r of records) {
    const gmv = toRwf(r.amount, r.currency);
    totalRwf += gmv;
    const prev = map.get(r.category) ?? { orders: 0, units: 0, gmvRwf: 0 };
    prev.orders += 1;
    prev.units += r.quantity;
    prev.gmvRwf += gmv;
    map.set(r.category, prev);
  }
  return Array.from(map.entries())
    .map(([category, v]) => ({
      category,
      orders: v.orders,
      units: v.units,
      gmvRwf: v.gmvRwf,
      sharePct: totalRwf > 0 ? Math.round((v.gmvRwf / totalRwf) * 100) : 0,
    }))
    .sort((a, b) => b.gmvRwf - a.gmvRwf);
}

function buildTrendBuckets(records: PlatformOrderRecord[], period: ReportPeriod, nowMs: number): TrendBucket[] {
  if (period === "7d") {
    const buckets: TrendBucket[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(nowMs - i * 86_400_000);
      const label = d.toLocaleDateString("en-US", { weekday: "short" });
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const dayEnd = dayStart + 86_400_000;
      const matching = records.filter((r) => {
        const t = Date.parse(r.createdAt);
        return t >= dayStart && t < dayEnd;
      });
      buckets.push({
        label,
        orders: matching.length,
        gmvRwf: matching.reduce((s, r) => s + toRwf(r.amount, r.currency), 0),
      });
    }
    return buckets;
  }

  const labels = ["Week 1", "Week 2", "Week 3", "This week"];
  return labels.map((label, idx) => {
    const weeksAgoStart = 4 - idx;
    const weeksAgoEnd = 3 - idx;
    const endTs = nowMs - weeksAgoEnd * 7 * 86_400_000;
    const startTs = nowMs - weeksAgoStart * 7 * 86_400_000;
    const matching = records.filter((r) => {
      const t = Date.parse(r.createdAt);
      return idx === 0 && period === "all" ? t < endTs : t >= startTs && t < endTs;
    });
    return {
      label,
      orders: matching.length,
      gmvRwf: matching.reduce((s, r) => s + toRwf(r.amount, r.currency), 0),
    };
  });
}

export function buildPlatformReport(opts: {
  period?: ReportPeriod;
  apiStats?: AdminStats | null;
  apiOrders?: AdminOrderRow[];
  apiUsers?: AdminUserRow[];
  includeLocal?: boolean;
} = {}): PlatformReport {
  const period = opts.period ?? "30d";
  const includeLocal = opts.includeLocal ?? true;
  const nowMs = Date.now();
  const catalog = includeLocal ? getLocalListings().filter((p) => p.status !== "removed") : [];
  const localOrders = includeLocal ? localOrdersToRecords(getLocalOrders(), catalog) : [];

  const usersByUid = new Map((opts.apiUsers ?? []).map((u) => [u.uid, u]));

  const apiRecords: PlatformOrderRecord[] = (opts.apiOrders ?? []).map((o) => {
    const prod = catalog.find((p) => p.id === o.product.id);
    const artisanUser = usersByUid.get(o.artisan.uid);
    const currency: Currency = o.currency === "USD" ? "USD" : "RWF";
    const fee = Math.round(o.agreedAmount * PLATFORM_FEE_RATE);
    return {
      id: o.id,
      createdAt: o.createdAt,
      productId: o.product.id,
      productTitle: o.product.title,
      productImage: prod?.images?.[0] ?? null,
      category: prod?.category ?? "Handcrafts",
      artisanId: o.artisan.uid,
      artisanName: o.artisan.name,
      storeName: o.artisan.name,
      artisanLogo: artisanUser?.photoUrl ?? null,
      artisanRegion: prod?.region ?? null,
      buyerName: o.buyer.name,
      quantity: 1,
      amount: o.agreedAmount,
      deliveryFee: o.deliveryFee ?? 0,
      totalPaid: o.totalPaid ?? o.agreedAmount + (o.deliveryFee ?? 0),
      currency,
      platformFee: fee,
      sellerNet: o.agreedAmount - fee,
      paymentMethod: o.paymentProvider === "pesapal" ? "card" : "momo",
      escrowStatus: normalizeEscrowStatus(o.escrowStatus),
      source: "api",
    };
  });

  const seenIds = new Set(apiRecords.map((r) => `${r.id}:${r.productId}`));
  const allOrders = [
    ...apiRecords,
    ...localOrders.filter((r) => !seenIds.has(`${r.id}:${r.productId}`)),
  ]
    .filter((r) => isWithinPeriod(r.createdAt, period, nowMs))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const revenueOrders = allOrders.filter((o) => isCountedInRevenue(o.escrowStatus));

  let totalGmvRwf = 0;
  let totalGmvUsd = 0;
  let platformFeesRwf = 0;
  let escrowHeldRwf = 0;
  let releasedRwf = 0;
  let totalUnits = 0;
  let needsAttentionCount = 0;

  for (const o of revenueOrders) {
    const rwf = toRwf(o.amount, o.currency);
    totalGmvRwf += rwf;
    if (o.currency === "USD") totalGmvUsd += o.amount;
    platformFeesRwf += toRwf(o.platformFee, o.currency);
    if (o.escrowStatus === "released") releasedRwf += rwf;
    if (o.escrowStatus === "held") escrowHeldRwf += rwf;
    if (o.escrowStatus === "refund_requested") needsAttentionCount += 1;
    totalUnits += o.quantity;
  }

  const artisanMap = new Map<string, ArtisanPerformance>();
  for (const u of opts.apiUsers ?? []) {
    if (u.productCount > 0 || u.orderCount > 0) {
      artisanMap.set(u.uid, {
        uid: u.uid,
        name: u.name,
        storeName: u.name,
        photoUrl: u.photoUrl,
        region: "Rwanda",
        verified: true,
        activeListings: u.productCount,
        ordersCount: 0,
        grossRwf: 0,
        feeRwf: 0,
        netRwf: 0,
        rating: null,
      });
    }
  }

  const profile = getLocalStorefrontProfile();
  if (catalog.length > 0 || revenueOrders.some((o) => o.artisanId === "local-studio")) {
    artisanMap.set("local-studio", {
      uid: "local-studio",
      name: profile?.artisanName?.trim() || profile?.storeName?.trim() || "Your Craft Studio",
      storeName: profile?.storeName?.trim() || "Your Craft Studio",
      photoUrl: profile?.logoUrl ?? null,
      region: profile?.storeRegion ?? catalog[0]?.region ?? "Kigali",
      verified: true,
      activeListings: catalog.filter((p) => p.status === "active").length,
      ordersCount: 0,
      grossRwf: 0,
      feeRwf: 0,
      netRwf: 0,
      rating: null,
    });
  }

  for (const o of revenueOrders) {
    const existing = artisanMap.get(o.artisanId) ?? {
      uid: o.artisanId,
      name: o.artisanName,
      storeName: o.storeName,
      photoUrl: o.artisanLogo ?? null,
      region: o.artisanRegion ?? "Rwanda",
      verified: true,
      activeListings: catalog.filter((p) => p.artisanId === o.artisanId && p.status === "active").length,
      ordersCount: 0,
      grossRwf: 0,
      feeRwf: 0,
      netRwf: 0,
      rating: null,
    };
    existing.ordersCount += 1;
    existing.grossRwf += toRwf(o.amount, o.currency);
    existing.feeRwf += toRwf(o.platformFee, o.currency);
    existing.netRwf += toRwf(o.sellerNet, o.currency);
    artisanMap.set(o.artisanId, existing);
  }

  const artisans = Array.from(artisanMap.values()).sort((a, b) => b.grossRwf - a.grossRwf);
  const releasedCount = revenueOrders.filter((o) => o.escrowStatus === "released").length;
  const fulfillmentRatePct =
    revenueOrders.length > 0 ? Math.round((releasedCount / revenueOrders.length) * 100) : 0;

  return {
    totalGmvRwf,
    totalGmvUsd,
    platformFeesRwf,
    escrowHeldRwf,
    releasedRwf,
    totalOrders: revenueOrders.length,
    totalUnits,
    activeListingsCount:
      opts.apiStats?.activeListings ?? catalog.filter((p) => p.status === "active").length,
    totalArtisansCount: opts.apiUsers?.length ?? artisans.length,
    fulfillmentRatePct,
    needsAttentionCount,
    orders: allOrders,
    categories: buildCategoryBreakdown(revenueOrders),
    artisans,
    trend: buildTrendBuckets(revenueOrders, period, nowMs),
  };
}

export function buildSellerReport(opts: {
  period?: ReportPeriod;
  userUid?: string | null;
  includeLocal?: boolean;
  sellerBrand?: {
    name: string;
    storeName: string;
    logoUrl?: string | null;
    region?: string | null;
  };
  apiListings?: Product[];
  apiSales?: DashboardOrder[];
} = {}): SellerReport {
  const period = opts.period ?? "30d";
  const includeLocal = opts.includeLocal ?? !opts.userUid;
  const nowMs = Date.now();
  const localListings = includeLocal ? getLocalListings().filter((p) => p.status !== "removed") : [];
  const apiListings = (opts.apiListings ?? []).filter((p) => p.status !== "removed");

  const seenListings = new Set(apiListings.map((p) => p.id));
  const sellerListings = [
    ...apiListings,
    ...localListings.filter((p) => !seenListings.has(p.id)),
  ];

  const localIds = new Set(localListings.map((p) => p.id));
  const localOrders = includeLocal
    ? localOrdersToRecords(getLocalOrders(), sellerListings).filter(
        (o) =>
          localIds.has(o.productId) ||
          o.artisanId === "local-studio" ||
          (opts.userUid ? o.artisanId === opts.userUid : false),
      )
    : [];

  const apiRecords = opts.apiSales
    ? apiOrdersToRecords(opts.apiSales, sellerListings, opts.sellerBrand)
    : [];

  const seenOrders = new Set(apiRecords.map((r) => `${r.id}:${r.productId}`));
  const orders = [
    ...apiRecords,
    ...localOrders.filter((r) => !seenOrders.has(`${r.id}:${r.productId}`)),
  ]
    .filter((r) => isWithinPeriod(r.createdAt, period, nowMs))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const revenueOrders = orders.filter((o) => isCountedInRevenue(o.escrowStatus));

  let grossSalesRwf = 0;
  let netEarningsRwf = 0;
  let platformFeesRwf = 0;
  let releasedEarningsRwf = 0;
  let escrowPendingRwf = 0;
  let grossSalesUsd = 0;
  let netEarningsUsd = 0;
  let releasedEarningsUsd = 0;
  let escrowPendingUsd = 0;
  let unitsSold = 0;

  const salesByProduct = new Map<string, { units: number; revenueRwf: number }>();

  for (const o of revenueOrders) {
    const gross = toRwf(o.amount, o.currency);
    const fee = toRwf(o.platformFee, o.currency);
    const net = toRwf(o.sellerNet, o.currency);
    grossSalesRwf += gross;
    platformFeesRwf += fee;
    netEarningsRwf += net;
    if (o.escrowStatus === "released") releasedEarningsRwf += net;
    else if (o.escrowStatus === "held") escrowPendingRwf += net;

    if (o.currency === "USD") {
      grossSalesUsd += o.amount;
      netEarningsUsd += o.sellerNet;
      if (o.escrowStatus === "released") releasedEarningsUsd += o.sellerNet;
      else if (o.escrowStatus === "held") escrowPendingUsd += o.sellerNet;
    }

    unitsSold += o.quantity;

    const prev = salesByProduct.get(o.productId) ?? { units: 0, revenueRwf: 0 };
    prev.units += o.quantity;
    prev.revenueRwf += gross;
    salesByProduct.set(o.productId, prev);
  }

  const products = sellerListings.map((p) => {
    const stat = salesByProduct.get(p.id) ?? { units: 0, revenueRwf: 0 };
    return {
      ...p,
      unitsSold: stat.units,
      revenueRwf: stat.revenueRwf,
    };
  });

  return {
    grossSalesRwf,
    netEarningsRwf,
    platformFeesRwf,
    releasedEarningsRwf,
    escrowPendingRwf,
    grossSalesUsd: Math.round(grossSalesUsd * 100) / 100,
    netEarningsUsd: Math.round(netEarningsUsd * 100) / 100,
    releasedEarningsUsd: Math.round(releasedEarningsUsd * 100) / 100,
    escrowPendingUsd: Math.round(escrowPendingUsd * 100) / 100,
    ordersCount: revenueOrders.length,
    unitsSold,
    avgOrderRwf: revenueOrders.length > 0 ? Math.round(grossSalesRwf / revenueOrders.length) : 0,
    products,
    orders,
    categories: buildCategoryBreakdown(revenueOrders),
    trend: buildTrendBuckets(revenueOrders, period, nowMs),
  };
}

export function downloadOrdersCsv(filename: string, orders: PlatformOrderRecord[]): void {
  if (typeof window === "undefined") return;
  const headers = [
    "Order ID",
    "Date",
    "Craft",
    "Category",
    "Studio / Brand",
    "Artisan",
    "Buyer",
    "Qty",
    "Amount",
    "Currency",
    "Platform Fee (5%)",
    "Seller Net",
    "Status",
  ];
  const escape = (val: string | number) => {
    const s = String(val);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replaceAll('"', '""')}"`
      : s;
  };
  const rows = orders.map((o) =>
    [
      o.id,
      o.createdAt.slice(0, 10),
      o.productTitle,
      o.category,
      o.storeName,
      o.artisanName,
      o.buyerName,
      o.quantity,
      o.amount,
      o.currency,
      o.platformFee,
      o.sellerNet,
      o.escrowStatus,
    ]
      .map(escape)
      .join(","),
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
