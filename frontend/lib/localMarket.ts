import type { Currency, Product } from "@/types";

const LISTINGS_KEY = "handi_local_listings_v1";
const ORDERS_KEY = "handi_local_orders_v1";
const CART_KEY = "handi_cart_v1";
export const STORE_PROFILE_KEY = "handi_storefront_profile_v1";

export interface LocalStorefrontProfile {
  storeName?: string;
  artisanName?: string;
  storeRegion?: string;
  storeBio?: string;
  logoUrl?: string | null;
  specialties?: string[];
}

export interface CartItem {
  product: Product;
  quantity: number;
  note?: string;
}

export interface LocalOrder {
  id: string;
  artisanId?: string;
  artisanName?: string;
  storeName?: string;
  artisanLogo?: string | null;
  artisanRegion?: string | null;
  items: Array<{
    productId: string;
    sku?: string | null;
    title: string;
    image: string | null;
    priceAmount: number;
    currency: Currency;
    quantity: number;
    note?: string;
    artisanId?: string;
    artisanName?: string;
    storeName?: string;
    artisanLogo?: string | null;
    artisanRegion?: string | null;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  currency: Currency;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryInstructions?: string;
  paymentMethod: "momo" | "card";
  status: "confirmed" | "in_production" | "delivered";
  createdAt: string;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues.
  }
}

/* ---- Local Storefront Profile --------------------------------------------- */

export function getLocalStorefrontProfile(): LocalStorefrontProfile | null {
  return readJson<LocalStorefrontProfile | null>(STORE_PROFILE_KEY, null);
}

export function saveLocalStorefrontProfile(profile: LocalStorefrontProfile): void {
  writeJson(STORE_PROFILE_KEY, profile);
}

/* ---- Local Seller Listings ------------------------------------------------ */

export function getLocalListings(): Product[] {
  return readJson<Product[]>(LISTINGS_KEY, []);
}

export function saveLocalListing(product: Product): Product {
  const list = getLocalListings().filter((p) => p.id !== product.id);
  const next = [product, ...list];
  writeJson(LISTINGS_KEY, next);
  return product;
}

export function updateLocalListing(id: string, patch: Partial<Product>): Product | null {
  const list = getLocalListings();
  const idx = list.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const updated: Product = {
    ...list[idx]!,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeJson(LISTINGS_KEY, list);
  return updated;
}

export function deleteLocalListing(id: string): void {
  const next = getLocalListings().filter((p) => p.id !== id);
  writeJson(LISTINGS_KEY, next);
}

/* ---- Shopping Bag (Cart) -------------------------------------------------- */

export function getStoredCart(): CartItem[] {
  return readJson<CartItem[]>(CART_KEY, []);
}

export function saveStoredCart(items: CartItem[]): void {
  writeJson(CART_KEY, items);
}

/* ---- Local Orders --------------------------------------------------------- */

export function getLocalOrders(): LocalOrder[] {
  return readJson<LocalOrder[]>(ORDERS_KEY, []);
}

export function saveLocalOrder(order: LocalOrder): LocalOrder {
  const next = [order, ...getLocalOrders()];
  writeJson(ORDERS_KEY, next);
  return order;
}

export function updateLocalOrderStatus(id: string, status: LocalOrder["status"]): LocalOrder | null {
  const orders = getLocalOrders();
  const idx = orders.findIndex((o) => o.id === id);
  if (idx === -1) return null;
  const updated = { ...orders[idx]!, status };
  orders[idx] = updated;
  writeJson(ORDERS_KEY, orders);
  return updated;
}

/** Converts a File into a compressed data URL for local-first seller uploads. */
export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file"));
    reader.readAsDataURL(file);
  });
}
