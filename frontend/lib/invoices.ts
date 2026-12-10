import { stripHtml } from "@/lib/html";
import { getLocalStorefrontProfile, type LocalOrder } from "@/lib/localMarket";
import type { PlatformOrderRecord } from "@/lib/reports";
import type {
  AdminOrderDetail,
  ArtisanStorefront,
  Currency,
  OrderDetail,
} from "@/types";

export interface InvoiceLineItem {
  productId: string;
  sku?: string | null;
  title: string;
  image?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  currency: Currency;
  note?: string;
}

export interface InvoiceData {
  invoiceNumber: string;
  orderId: string;
  issuedAt: string;
  escrowStatus: string;
  paymentMethodLabel: string;
  paymentPlan?: "full" | "deposit";
  depositAmount?: number;
  finalAmount?: number;
  finalPaid?: boolean;
  currency: Currency;
  subtotal: number;
  deliveryFee: number;
  totalPaid: number;
  platformFee?: number;
  sellerNet?: number;
  buyer: {
    name: string;
    contact?: string | null;
    address?: string | null;
    deliveryInstructions?: string | null;
  };
  seller: {
    storeName: string;
    artisanName: string;
    logoUrl?: string | null;
    region?: string | null;
  };
  items: InvoiceLineItem[];
  audience?: "buyer" | "seller" | "admin";
}

function toCurrency(val: string | undefined): Currency {
  return val === "USD" ? "USD" : "RWF";
}

function plainTextOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = stripHtml(raw);
  return cleaned.length > 0 ? cleaned : null;
}

export function invoiceFromLocalOrder(
  order: LocalOrder,
  audience: InvoiceData["audience"] = "buyer",
): InvoiceData {
  const first = order.items[0];
  const localProfile = getLocalStorefrontProfile();
  const artisanId = order.artisanId ?? first?.artisanId ?? "local-studio";
  const storeName =
    order.storeName?.trim() ||
    first?.storeName?.trim() ||
    (artisanId === "local-studio" ? localProfile?.storeName?.trim() : undefined) ||
    order.artisanName?.trim() ||
    first?.artisanName?.trim() ||
    localProfile?.artisanName?.trim() ||
    "Artisan Studio";
  const artisanName =
    order.artisanName?.trim() ||
    first?.artisanName?.trim() ||
    (artisanId === "local-studio" ? localProfile?.artisanName?.trim() : undefined) ||
    storeName;
  const logoUrl =
    order.artisanLogo ??
    first?.artisanLogo ??
    (artisanId === "local-studio" ? localProfile?.logoUrl ?? null : null);
  const region =
    order.artisanRegion ??
    first?.artisanRegion ??
    (artisanId === "local-studio" ? localProfile?.storeRegion ?? null : null);

  const fee = Math.round(order.subtotal * 0.05);

  return {
    invoiceNumber: `INV-${order.id.replace(/^ORD-/, "")}`,
    orderId: order.id,
    issuedAt: order.createdAt,
    escrowStatus: order.status === "delivered" ? "released" : "held",
    paymentMethodLabel:
      order.paymentMethod === "momo" ? "Mobile Money (MTN MoMo / Airtel)" : "Card (Pesapal)",
    currency: order.currency,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    totalPaid: order.total,
    platformFee: fee,
    sellerNet: order.subtotal - fee,
    buyer: {
      name: order.buyerName,
      contact: order.buyerPhone,
      address: order.deliveryAddress,
      deliveryInstructions: plainTextOrNull(order.deliveryInstructions),
    },
    seller: {
      storeName,
      artisanName,
      logoUrl,
      region,
    },
    items: order.items.map((item) => ({
      productId: item.productId,
      sku: item.sku ?? null,
      title: item.title,
      image: item.image,
      quantity: item.quantity,
      unitPrice: item.priceAmount,
      lineTotal: item.priceAmount * item.quantity,
      currency: item.currency,
      note: plainTextOrNull(item.note) ?? undefined,
    })),
    audience,
  };
}

export function invoiceFromOrderDetail(
  detail: OrderDetail,
  storefront?: ArtisanStorefront | null,
  audience: InvoiceData["audience"] = "buyer",
): InvoiceData {
  const { order, product, buyer, artisan } = detail;
  const currency = toCurrency(order.currency);
  const qty = order.quantity && order.quantity > 0 ? order.quantity : 1;
  const unitPrice = Math.round((order.agreedAmount / qty) * 100) / 100;
  const fee = Math.round(order.agreedAmount * 0.05);

  return {
    invoiceNumber: `INV-${order.id.slice(0, 8).toUpperCase()}`,
    orderId: order.id,
    issuedAt: order.createdAt,
    escrowStatus: order.escrowStatus,
    paymentMethodLabel:
      order.paymentProvider === "pesapal"
        ? "Card (Pesapal)"
        : "Mobile Money (Paypack / MoMo)",
    paymentPlan: order.paymentPlan,
    depositAmount: order.depositAmount,
    finalAmount: order.finalAmount,
    finalPaid: order.finalPaid,
    currency,
    subtotal: order.agreedAmount,
    deliveryFee: order.deliveryFee,
    totalPaid: order.totalPaid,
    platformFee: fee,
    sellerNet: order.agreedAmount - fee,
    buyer: {
      name: buyer.name,
      contact: order.buyerPhoneNumber,
      address: order.deliveryAddress ?? null,
      deliveryInstructions: plainTextOrNull(order.deliveryInstructions),
    },
    seller: {
      storeName:
        storefront?.storeName?.trim() ||
        artisan.storeName?.trim() ||
        product?.artisanStoreName?.trim() ||
        artisan.name,
      artisanName: artisan.name || product?.artisanName || "Artisan",
      logoUrl: storefront?.photoUrl ?? artisan.photoUrl,
      region: storefront?.storeRegion ?? null,
    },
    items: [
      {
        productId: order.productId,
        sku: product?.sku ?? null,
        title: product?.title ?? "Handcrafted piece",
        image: product?.images?.[0] ?? null,
        quantity: qty,
        unitPrice,
        lineTotal: order.agreedAmount,
        currency,
        note: plainTextOrNull(order.customRequestNote) ?? undefined,
      },
    ],
    audience,
  };
}

export function invoiceFromAdminDetail(detail: AdminOrderDetail): InvoiceData {
  const { order, product, buyer, artisan } = detail;
  const currency = toCurrency(order.currency);
  const qty = order.quantity && order.quantity > 0 ? order.quantity : 1;
  const unitPrice = Math.round((order.agreedAmount / qty) * 100) / 100;
  const fee = Math.round(order.agreedAmount * 0.05);

  return {
    invoiceNumber: `INV-${order.id.slice(0, 8).toUpperCase()}`,
    orderId: order.id,
    issuedAt: order.createdAt,
    escrowStatus: order.escrowStatus,
    paymentMethodLabel:
      order.paymentProvider === "pesapal"
        ? "Card (Pesapal)"
        : "Mobile Money (Paypack / MoMo)",
    paymentPlan: order.paymentPlan,
    depositAmount: order.depositAmount,
    finalAmount: order.finalAmount,
    finalPaid: order.finalPaid,
    currency,
    subtotal: order.agreedAmount,
    deliveryFee: order.deliveryFee,
    totalPaid: order.totalPaid,
    platformFee: fee,
    sellerNet: order.agreedAmount - fee,
    buyer: {
      name: buyer?.name ?? "Customer",
      contact: order.buyerPhoneNumber ?? buyer?.email ?? null,
      address: order.deliveryAddress ?? null,
      deliveryInstructions: plainTextOrNull(order.deliveryInstructions),
    },
    seller: {
      storeName: artisan?.storeName?.trim() || artisan?.name || "Artisan Studio",
      artisanName: artisan?.name ?? "Artisan",
      logoUrl: artisan?.photoUrl ?? null,
      region: artisan?.storeRegion ?? product?.region ?? null,
    },
    items: [
      {
        productId: order.productId,
        sku: product?.sku ?? null,
        title: product?.title ?? "Handcrafted piece",
        image: product?.images?.[0] ?? null,
        quantity: qty,
        unitPrice,
        lineTotal: order.agreedAmount,
        currency,
        note: plainTextOrNull(order.customRequestNote) ?? undefined,
      },
    ],
    audience: "admin",
  };
}

export function invoiceFromPlatformRecord(
  rec: PlatformOrderRecord,
  audience: InvoiceData["audience"] = "seller",
  overrideBrand?: {
    storeName?: string | null;
    artisanName?: string | null;
    logoUrl?: string | null;
    region?: string | null;
  },
): InvoiceData {
  const unitPrice = Math.round((rec.amount / Math.max(1, rec.quantity)) * 100) / 100;
  return {
    invoiceNumber: `INV-${rec.id.replace(/^ORD-/, "").slice(0, 8).toUpperCase()}`,
    orderId: rec.id,
    issuedAt: rec.createdAt,
    escrowStatus: rec.escrowStatus,
    paymentMethodLabel:
      rec.paymentMethod === "momo" ? "Mobile Money (MTN MoMo / Airtel)" : "Card (Pesapal)",
    currency: rec.currency,
    subtotal: rec.amount,
    deliveryFee: rec.deliveryFee,
    totalPaid: rec.totalPaid,
    platformFee: rec.platformFee,
    sellerNet: rec.sellerNet,
    buyer: {
      name: rec.buyerName,
      contact: rec.buyerPhone ?? null,
      address: rec.deliveryAddress ?? null,
      deliveryInstructions: plainTextOrNull(rec.deliveryInstructions),
    },
    seller: {
      storeName: overrideBrand?.storeName?.trim() || rec.storeName || rec.artisanName,
      artisanName: overrideBrand?.artisanName?.trim() || rec.artisanName,
      logoUrl: overrideBrand?.logoUrl ?? rec.artisanLogo ?? null,
      region: overrideBrand?.region ?? rec.artisanRegion ?? null,
    },
    items: [
      {
        productId: rec.productId,
        title: rec.productTitle,
        image: rec.productImage ?? null,
        quantity: rec.quantity,
        unitPrice,
        lineTotal: rec.amount,
        currency: rec.currency,
        note: plainTextOrNull(rec.note) ?? undefined,
      },
    ],
    audience,
  };
}
