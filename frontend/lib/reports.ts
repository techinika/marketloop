import { DUMMY_ARTISANS, DUMMY_PRODUCTS } from "@/lib/dummyData";
import { getLocalListings, getLocalOrders, type LocalOrder } from "@/lib/localMarket";
import type {
  AdminOrderRow,
  AdminStats,
  AdminUserRow,
  Currency,
  DashboardOrder,
  Product,
} from "@/types";

export type ReportPeriod = "7d" | "30d" | "all";

export interface PlatformOrderRecord {
  id: string;
  createdAt: string;
  productId: string;
  productTitle: string;
  category: string;
  artisanId: string;
  artisanName: string;
  buyerName: string;
  quantity: number;
  amount: number;
  currency: Currency;
  platformFee: number;
  sellerNet: number;
  paymentMethod: "momo" | "card";
  escrowStatus: "held" | "released" | "pending_payment" | "refund_requested";
  source: "local" | "baseline" | "api";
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

function isWithinPeriod(iso: string, period: ReportPeriod, nowMs: number): boolean {
  if (period === "all") return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return true;
  const days = period === "7d" ? 7 : 30;
  return nowMs - ts <= days * 86_400_000;
}

function getAllCatalogProducts(): Product[] {
  const local = getLocalListings().filter((p) => p.status !== "removed");
  const seen = new Set(local.map((p) => p.id));
  return [...local, ...DUMMY_PRODUCTS.filter((p) => !seen.has(p.id))];
}

function artisanNameFor(uid: string): string {
  if (uid === "local-studio") return "Your Craft Studio";
  const found = DUMMY_ARTISANS.find((a) => a.uid === uid);
  return found?.storeName ?? found?.name ?? "Rwandan Artisan";
}

function buildBaselineOrders(nowMs: number): PlatformOrderRecord[] {
  const day = 86_400_000;
  const seeds: Array<{
    id: string;
    daysAgo: number;
    productIndex: number;
    buyerName: string;
    qty: number;
    paymentMethod: "momo" | "card";
    escrowStatus: PlatformOrderRecord["escrowStatus"];
    overrideArtisanId?: string;
    overrideArtisanName?: string;
  }> = [
    { id: "HND-4091", daysAgo: 1, productIndex: 0, buyerName: "Claire Uwimana", qty: 2, paymentMethod: "momo", escrowStatus: "held" },
    { id: "HND-4088", daysAgo: 2, productIndex: 3, buyerName: "Marcus Bell", qty: 3, paymentMethod: "card", escrowStatus: "released" },
    { id: "HND-4082", daysAgo: 4, productIndex: 1, buyerName: "Sonia Mugisha", qty: 1, paymentMethod: "momo", escrowStatus: "released" },
    { id: "HND-4075", daysAgo: 6, productIndex: 4, buyerName: "David Nkurunziza", qty: 2, paymentMethod: "momo", escrowStatus: "released" },
    { id: "HND-4069", daysAgo: 9, productIndex: 2, buyerName: "Elena Vance", qty: 2, paymentMethod: "card", escrowStatus: "released" },
    { id: "HND-4061", daysAgo: 12, productIndex: 5, buyerName: "Patrick Habimana", qty: 3, paymentMethod: "momo", escrowStatus: "released" },
    { id: "HND-4053", daysAgo: 15, productIndex: 0, buyerName: "Grace Mukamana", qty: 1, paymentMethod: "momo", escrowStatus: "released", overrideArtisanId: "local-studio", overrideArtisanName: "Your Craft Studio" },
    { id: "HND-4047", daysAgo: 19, productIndex: 3, buyerName: "Lucas Meyer", qty: 2, paymentMethod: "card", escrowStatus: "released", overrideArtisanId: "local-studio", overrideArtisanName: "Your Craft Studio" },
    { id: "HND-4039", daysAgo: 24, productIndex: 2, buyerName: "Amina Kamanzi", qty: 1, paymentMethod: "momo", escrowStatus: "released" },
    { id: "HND-4028", daysAgo: 28, productIndex: 1, buyerName: "Nadine Iradukunda", qty: 1, paymentMethod: "momo", escrowStatus: "refund_requested" },
  ];

  return seeds.map((s) => {
    const product = DUMMY_PRODUCTS[s.productIndex % DUMMY_PRODUCTS.length]!;
    const amount = product.priceAmount * s.qty;
    const fee = Math.round(amount * PLATFORM_FEE_RATE);
    const artisanId = s.overrideArtisanId ?? product.artisanId;
    return {
      id: s.id,
      createdAt: new Date(nowMs - s.daysAgo * day).toISOString(),
      productId: product.id,
      productTitle: product.title,
      category: product.category,
      artisanId,
      artisanName: s.overrideArtisanName ?? artisanNameFor(artisanId),
      buyerName: s.buyerName,
      quantity: s.qty,
      amount,
      currency: product.priceCurrency,
      platformFee: fee,
      sellerNet: amount - fee,
      paymentMethod: s.paymentMethod,
      escrowStatus: s.escrowStatus,
      source: "baseline",
    };
  });
}

function localOrdersToRecords(orders: LocalOrder[], catalog: Product[]): PlatformOrderRecord[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const records: PlatformOrderRecord[] = [];
  for (const order of orders) {
    for (const item of order.items) {
      const prod = byId.get(item.productId);
      const amount = item.priceAmount * item.quantity;
      const fee = Math.round(amount * PLATFORM_FEE_RATE);
      const artisanId = prod?.artisanId ?? "local-studio";
      records.push({
        id: order.id,
        createdAt: order.createdAt,
        productId: item.productId,
        productTitle: item.title,
        category: prod?.category ?? "Handcrafts",
        artisanId,
        artisanName: artisanNameFor(artisanId),
        buyerName: order.buyerName,
        quantity: item.quantity,
        amount,
        currency: item.currency,
        platformFee: fee,
        sellerNet: amount - fee,
        paymentMethod: order.paymentMethod,
        escrowStatus: order.status === "delivered" ? "released" : "held",
        source: "local",
      });
    }
  }
  return records;
}

function apiOrdersToRecords(orders: DashboardOrder[], catalog: Product[]): PlatformOrderRecord[] {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  return orders.map((o) => {
    const prod = byId.get(o.productId);
    const currency: Currency = o.currency === "USD" ? "USD" : "RWF";
    const fee = Math.round(o.agreedAmount * PLATFORM_FEE_RATE);
    const escrowStatus: PlatformOrderRecord["escrowStatus"] =
      o.escrowStatus === "released"
        ? "released"
        : o.escrowStatus === "refund_requested"
          ? "refund_requested"
          : o.escrowStatus === "pending_payment"
            ? "pending_payment"
            : "held";
    return {
      id: o.id,
      createdAt: o.createdAt,
      productId: o.productId,
      productTitle: o.product?.title ?? prod?.title ?? "Handcraft piece",
      category: prod?.category ?? "Handcrafts",
      artisanId: o.artisanId,
      artisanName: artisanNameFor(o.artisanId),
      buyerName: o.buyer?.name ?? "Customer",
      quantity: o.quantity ?? 1,
      amount: o.agreedAmount,
      currency,
      platformFee: fee,
      sellerNet: o.agreedAmount - fee,
      paymentMethod: o.paymentProvider === "pesapal" ? "card" : "momo",
      escrowStatus,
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

  // 4 weekly buckets for 30d or all time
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
} = {}): PlatformReport {
  const period = opts.period ?? "30d";
  const nowMs = Date.now();
  const catalog = getAllCatalogProducts();
  const localOrders = localOrdersToRecords(getLocalOrders(), catalog);
  const baseline = buildBaselineOrders(nowMs);

  const apiRecords: PlatformOrderRecord[] = (opts.apiOrders ?? []).map((o) => {
    const prod = catalog.find((p) => p.id === o.product.id);
    const currency: Currency = o.currency === "USD" ? "USD" : "RWF";
    const fee = Math.round(o.agreedAmount * PLATFORM_FEE_RATE);
    return {
      id: o.id,
      createdAt: o.createdAt,
      productId: o.product.id,
      productTitle: o.product.title,
      category: prod?.category ?? "Handcrafts",
      artisanId: o.artisan.uid,
      artisanName: o.artisan.name,
      buyerName: o.buyer.name,
      quantity: 1,
      amount: o.agreedAmount,
      currency,
      platformFee: fee,
      sellerNet: o.agreedAmount - fee,
      paymentMethod: o.paymentProvider === "pesapal" ? "card" : "momo",
      escrowStatus:
        o.escrowStatus === "released"
          ? "released"
          : o.escrowStatus === "refund_requested"
            ? "refund_requested"
            : o.escrowStatus === "pending_payment"
              ? "pending_payment"
              : "held",
      source: "api",
    };
  });

  const allOrders = (apiRecords.length > 0 ? [...localOrders, ...apiRecords] : [...localOrders, ...baseline])
    .filter((r) => isWithinPeriod(r.createdAt, period, nowMs))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  let totalGmvRwf = 0;
  let totalGmvUsd = 0;
  let platformFeesRwf = 0;
  let escrowHeldRwf = 0;
  let releasedRwf = 0;
  let totalUnits = 0;
  let needsAttentionCount = 0;

  for (const o of allOrders) {
    const rwf = toRwf(o.amount, o.currency);
    totalGmvRwf += rwf;
    if (o.currency === "USD") totalGmvUsd += o.amount;
    platformFeesRwf += toRwf(o.platformFee, o.currency);
    if (o.escrowStatus === "released") releasedRwf += rwf;
    if (o.escrowStatus === "held") escrowHeldRwf += rwf;
    if (o.escrowStatus === "refund_requested") needsAttentionCount += 1;
    totalUnits += o.quantity;
  }

  // Artisan leaderboard
  const artisanMap = new Map<string, ArtisanPerformance>();
  for (const a of DUMMY_ARTISANS) {
    artisanMap.set(a.uid, {
      uid: a.uid,
      name: a.storeName ?? a.name,
      region: a.storeRegion ?? "Rwanda",
      verified: a.isVerifiedSeller,
      activeListings: catalog.filter((p) => p.artisanId === a.uid && p.status === "active").length,
      ordersCount: 0,
      grossRwf: 0,
      feeRwf: 0,
      netRwf: 0,
      rating: a.avgRating,
    });
  }

  const localListings = getLocalListings().filter((p) => p.status !== "removed");
  if (localListings.length > 0 || allOrders.some((o) => o.artisanId === "local-studio")) {
    artisanMap.set("local-studio", {
      uid: "local-studio",
      name: "Your Craft Studio",
      region: localListings[0]?.region ?? "Kigali",
      verified: true,
      activeListings: localListings.filter((p) => p.status === "active").length,
      ordersCount: 0,
      grossRwf: 0,
      feeRwf: 0,
      netRwf: 0,
      rating: 5.0,
    });
  }

  for (const o of allOrders) {
    const existing = artisanMap.get(o.artisanId) ?? {
      uid: o.artisanId,
      name: o.artisanName,
      region: "Rwanda",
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
  const releasedCount = allOrders.filter((o) => o.escrowStatus === "released").length;
  const fulfillmentRatePct =
    allOrders.length > 0 ? Math.round((releasedCount / allOrders.length) * 100) : 100;

  return {
    totalGmvRwf,
    totalGmvUsd,
    platformFeesRwf,
    escrowHeldRwf,
    releasedRwf,
    totalOrders: allOrders.length,
    totalUnits,
    activeListingsCount: opts.apiStats?.activeListings ?? catalog.filter((p) => p.status === "active").length,
    totalArtisansCount: opts.apiUsers?.length ?? artisans.length,
    fulfillmentRatePct,
    needsAttentionCount,
    orders: allOrders,
    categories: buildCategoryBreakdown(allOrders),
    artisans,
    trend: buildTrendBuckets(allOrders, period, nowMs),
  };
}

export function buildSellerReport(opts: {
  period?: ReportPeriod;
  userUid?: string | null;
  apiListings?: Product[];
  apiSales?: DashboardOrder[];
} = {}): SellerReport {
  const period = opts.period ?? "30d";
  const nowMs = Date.now();
  const catalog = getAllCatalogProducts();
  const localListings = getLocalListings().filter((p) => p.status !== "removed");
  const sellerListings =
    opts.apiListings && opts.apiListings.length > 0
      ? opts.apiListings.filter((p) => p.status !== "removed")
      : localListings.length > 0
        ? localListings
        : DUMMY_PRODUCTS.slice(0, 3);

  const localIds = new Set(localListings.map((p) => p.id));
  const localOrders = localOrdersToRecords(getLocalOrders(), catalog).filter(
    (o) => localIds.has(o.productId) || o.artisanId === "local-studio" || o.source === "local",
  );

  const apiRecords = opts.apiSales ? apiOrdersToRecords(opts.apiSales, catalog) : [];
  const baselineForSeller = buildBaselineOrders(nowMs).filter(
    (o) => o.artisanId === "local-studio" || sellerListings.some((p) => p.id === o.productId),
  );

  const orders = (apiRecords.length > 0 ? [...localOrders, ...apiRecords] : [...localOrders, ...baselineForSeller])
    .filter((r) => isWithinPeriod(r.createdAt, period, nowMs))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  let grossSalesRwf = 0;
  let netEarningsRwf = 0;
  let platformFeesRwf = 0;
  let releasedEarningsRwf = 0;
  let escrowPendingRwf = 0;
  let unitsSold = 0;

  const salesByProduct = new Map<string, { units: number; revenueRwf: number }>();

  for (const o of orders) {
    const gross = toRwf(o.amount, o.currency);
    const fee = toRwf(o.platformFee, o.currency);
    const net = toRwf(o.sellerNet, o.currency);
    grossSalesRwf += gross;
    platformFeesRwf += fee;
    netEarningsRwf += net;
    if (o.escrowStatus === "released") releasedEarningsRwf += net;
    else if (o.escrowStatus === "held") escrowPendingRwf += net;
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
    ordersCount: orders.length,
    unitsSold,
    avgOrderRwf: orders.length > 0 ? Math.round(grossSalesRwf / orders.length) : 0,
    products,
    orders,
    categories: buildCategoryBreakdown(orders),
    trend: buildTrendBuckets(orders, period, nowMs),
  };
}

export function downloadOrdersCsv(filename: string, orders: PlatformOrderRecord[]): void {
  if (typeof window === "undefined") return;
  const headers = [
    "Order ID",
    "Date",
    "Craft",
    "Category",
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
