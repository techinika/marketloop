"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { useCart } from "@/components/CartContext";
import { useSession } from "@/components/SessionContext";
import { useToast } from "@/components/ui/Toast";
import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { createCartOrder, fetchOrder } from "@/lib/orders";
import {
  getLocalStorefrontProfile,
  saveLocalOrder,
  type CartItem,
  type LocalOrder,
} from "@/lib/localMarket";
import { invoiceFromLocalOrder } from "@/lib/invoices";
import { DocumentModal } from "@/components/documents/DocumentModal";
import { InvoiceSheet } from "@/components/documents/InvoiceDocument";
import { RichText } from "@/components/ui/RichText";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { SafeImage } from "@/components/ui/SafeImage";
import { sanitizeDescription, stripHtml } from "@/lib/html";
import type { Currency, EscrowStatus, Order } from "@/types";
import { cn } from "@/lib/cn";

const PHONE_RE = /^\+?\d{9,15}$/;

function computeDeliveryTotal(items: CartItem[]): number {
  const byArtisan = new Map<string, number>();
  for (const item of items) {
    if (item.product.deliveryFeePayer !== "buyer") continue;
    const fee = item.product.deliveryFee ?? 0;
    const prev = byArtisan.get(item.product.artisanId) ?? 0;
    if (fee > prev) byArtisan.set(item.product.artisanId, fee);
  }
  let sum = 0;
  for (const v of byArtisan.values()) sum += v;
  return sum;
}

interface BatchReceipt {
  cartCheckoutId: string;
  primaryOrderId: string;
  orders: Order[];
  total: number;
  currency: Currency;
  deliveryAddress: string;
  buyerPhone: string;
  deliveryInstructions?: string;
  escrowStatus: EscrowStatus;
}

export function CartDrawer() {
  const { user } = useSession();
  return <CartDrawerPanel key={user?.uid ?? "guest"} />;
}

function CartDrawerPanel() {
  const { items, count, isOpen, closeCart, updateQuantity, removeItem, clearCart } = useCart();
  const { user, firebaseUser, firebaseConfigured, openAuthSheet, saveDeliveryAddress } = useSession();
  const { toast } = useToast();

  const [step, setStep] = useState<"bag" | "checkout" | "receipt">("bag");
  const [buyerName, setBuyerName] = useState(() => user?.name ?? "");
  const [buyerPhone, setBuyerPhone] = useState(() => user?.phone ?? "");
  const [deliveryAddress, setDeliveryAddress] = useState(() => user?.savedDeliveryAddress ?? "");
  const [saveAddressToAccount, setSaveAddressToAccount] = useState(false);
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"momo" | "card">("momo");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<LocalOrder | null>(null);
  const [placedBatch, setPlacedBatch] = useState<BatchReceipt | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || !user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill buyer details when async profile loads
    setBuyerName((prev) => prev || user.name);
    if (user.phone) {
      setBuyerPhone((prev) => prev || user.phone || "");
    }
    if (user.savedDeliveryAddress) {
      setDeliveryAddress((prev) => prev || user.savedDeliveryAddress || "");
    }
  }, [isOpen, user]);

  const handleClose = useCallback(() => {
    setInvoiceOpen(false);
    if (step === "receipt") {
      setStep("bag");
      setPlacedOrder(null);
      setPlacedBatch(null);
    }
    setError(null);
    closeCart();
  }, [step, closeCart]);

  useEffect(() => {
    if (!isOpen) return;
    if (items.length > 0 && step === "receipt") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- show new bag items instead of stale receipt
      setStep("bag");
      setPlacedOrder(null);
      setPlacedBatch(null);
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, items.length, step, handleClose]);

  // Poll RWF Paypack batch checkout until webhook updates escrowStatus.
  useEffect(() => {
    if (
      !isOpen ||
      step !== "receipt" ||
      !placedBatch ||
      !firebaseUser ||
      placedBatch.escrowStatus !== "pending_payment"
    ) {
      return;
    }
    let cancelled = false;
    const tick = async () => {
      try {
        const detail = await fetchOrder(placedBatch.primaryOrderId);
        if (cancelled) return;
        const nextStatus = detail.order.escrowStatus;
        if (nextStatus !== placedBatch.escrowStatus) {
          setPlacedBatch((prev) => (prev ? { ...prev, escrowStatus: nextStatus } : prev));
        }
      } catch {
        // Keep polling on transient network errors
      }
    };
    void tick();
    const interval = setInterval(() => void tick(), 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOpen, step, placedBatch, firebaseUser]);

  if (!isOpen) return null;

  const currencies = Array.from(new Set(items.map((item) => item.product.priceCurrency)));
  const hasMixedCurrencies = currencies.length > 1;
  const primaryCurrency: Currency = currencies[0] === "USD" ? "USD" : "RWF";
  const subtotal = hasMixedCurrencies
    ? 0
    : items.reduce((sum, item) => sum + item.product.priceAmount * item.quantity, 0);
  const deliveryFee = hasMixedCurrencies ? 0 : computeDeliveryTotal(items);
  const total = subtotal + deliveryFee;

  const groupedTotals = currencies.map((currency) => {
    const currencyItems = items.filter((item) => item.product.priceCurrency === currency);
    const curSubtotal = currencyItems.reduce(
      (sum, item) => sum + item.product.priceAmount * item.quantity,
      0,
    );
    const curDelivery = computeDeliveryTotal(currencyItems);
    return { currency, subtotal: curSubtotal, delivery: curDelivery, total: curSubtotal + curDelivery };
  });

  const hasLocalItems = items.some((i) => i.product.id.startsWith("local-"));
  const hasBackendItems = items.some((i) => !i.product.id.startsWith("local-"));

  const handleCheckoutStep = () => {
    setError(null);
    if (firebaseConfigured && !firebaseUser && hasBackendItems) {
      openAuthSheet("buyer");
      return;
    }
    setPaymentMethod(primaryCurrency === "USD" ? "card" : "momo");
    setStep("checkout");
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (hasMixedCurrencies) {
      return setError("Please remove items from one currency so your order uses a single currency.");
    }
    if (hasLocalItems && hasBackendItems) {
      return setError("Please separate local preview items from live catalog items before checkout.");
    }
    if (!deliveryAddress.trim()) {
      return setError("Please enter a delivery address or city.");
    }

    const trimmedAddress = deliveryAddress.trim();
    const cleanedInstructions = stripHtml(deliveryInstructions)
      ? sanitizeDescription(deliveryInstructions)
      : undefined;

    // Live backend batch checkout via POST /orders/cart
    if (firebaseUser && !hasLocalItems) {
      if (primaryCurrency === "RWF" && !PHONE_RE.test(buyerPhone.trim())) {
        return setError("Enter a valid MTN MoMo / Airtel number, e.g. 0788123456.");
      }
      setSubmitting(true);
      try {
        if (saveAddressToAccount && trimmedAddress) {
          await saveDeliveryAddress(trimmedAddress).catch(() => {});
        }
        const res = await createCartOrder({
          items: items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            ...(i.note?.trim() ? { note: i.note.trim() } : {}),
          })),
          phoneNumber: primaryCurrency === "RWF" ? buyerPhone.trim() : undefined,
          deliveryAddress: trimmedAddress,
          deliveryInstructions: cleanedInstructions,
        });
        clearCart();
        setDeliveryInstructions("");

        if (res.redirectUrl) {
          window.location.assign(res.redirectUrl);
          return;
        }

        setPlacedBatch({
          cartCheckoutId: res.cartCheckoutId,
          primaryOrderId: res.primaryOrder.id,
          orders: res.orders,
          total: res.total,
          currency: res.currency,
          deliveryAddress: trimmedAddress,
          buyerPhone: buyerPhone.trim(),
          deliveryInstructions: cleanedInstructions,
          escrowStatus: res.primaryOrder.escrowStatus,
        });
        setStep("receipt");
        toast({
          title: "Payment prompt sent",
          description: "Approve Mobile Money on your phone to confirm escrow.",
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not place your bag order.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Require sign-in when Firebase Auth is configured on live catalog items.
    if (firebaseConfigured && !firebaseUser) {
      openAuthSheet("buyer");
      return;
    }

    // Offline / non-Firebase preview mode fallback
    if (!buyerName.trim()) return setError("Please enter your full name.");
    if (!buyerPhone.trim()) return setError("Please enter your phone or MoMo number.");

    const localProfile = getLocalStorefrontProfile();
    const firstProduct = items[0]?.product;
    const primaryArtisanId = firstProduct?.artisanId ?? "local-studio";
    const isPrimaryLocal = primaryArtisanId === "local-studio";
    const primaryStoreName =
      firstProduct?.artisanStoreName?.trim() ||
      firstProduct?.artisanName?.trim() ||
      (isPrimaryLocal
        ? localProfile?.storeName?.trim() || "Your Craft Studio"
        : firstProduct?.region
          ? `Artisan Studio · ${firstProduct.region}`
          : "Artisan Studio");
    const primaryArtisanName =
      firstProduct?.artisanName?.trim() ||
      (isPrimaryLocal
        ? localProfile?.artisanName?.trim() || primaryStoreName
        : primaryStoreName);
    const primaryLogo = isPrimaryLocal ? localProfile?.logoUrl ?? null : null;
    const primaryRegion =
      firstProduct?.region ??
      (isPrimaryLocal ? localProfile?.storeRegion ?? null : null);

    const order: LocalOrder = {
      id: `ORD-${crypto.randomUUID().replace(/-/g, "").slice(0, 5).toUpperCase()}`,
      artisanId: primaryArtisanId,
      storeName: primaryStoreName,
      artisanName: primaryArtisanName,
      artisanLogo: primaryLogo,
      artisanRegion: primaryRegion,
      items: items.map((item) => {
        const isLocalStudio = item.product.artisanId === "local-studio";
        const itemStore =
          item.product.artisanStoreName?.trim() ||
          item.product.artisanName?.trim() ||
          (isLocalStudio
            ? localProfile?.storeName?.trim() || "Your Craft Studio"
            : item.product.region
              ? `Artisan Studio · ${item.product.region}`
              : "Artisan Studio");
        const itemArtisanName =
          item.product.artisanName?.trim() ||
          (isLocalStudio
            ? localProfile?.artisanName?.trim() || itemStore
            : itemStore);
        return {
          productId: item.product.id,
          sku: item.product.sku ?? null,
          title: item.product.title,
          image: item.product.images[0] ?? null,
          priceAmount: item.product.priceAmount,
          currency: item.product.priceCurrency,
          quantity: item.quantity,
          note: item.note,
          artisanId: item.product.artisanId,
          storeName: itemStore,
          artisanName: itemArtisanName,
          artisanLogo: isLocalStudio ? localProfile?.logoUrl ?? null : null,
          artisanRegion:
            item.product.region ??
            (isLocalStudio ? localProfile?.storeRegion ?? null : null),
        };
      }),
      subtotal,
      deliveryFee,
      total,
      currency: primaryCurrency,
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      deliveryAddress: trimmedAddress,
      deliveryInstructions: cleanedInstructions,
      paymentMethod,
      status: items.some((i) => i.product.productType === "made_to_order")
        ? "in_production"
        : "confirmed",
      createdAt: new Date().toISOString(),
    };

    saveLocalOrder(order);
    if (user && saveAddressToAccount && trimmedAddress) {
      void saveDeliveryAddress(trimmedAddress).catch(() => {});
    }
    clearCart();
    setDeliveryInstructions("");
    setPlacedOrder(order);
    setStep("receipt");
    toast({
      title: "Order confirmed",
      description: `Order ${order.id} has been sent to the artisan.`,
    });
  };

  const isLiveBackendCheckout = Boolean(firebaseUser && !hasLocalItems);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end">
      <button
        type="button"
        aria-label="Close bag"
        onClick={handleClose}
        className="fixed inset-0 bg-foreground/35 backdrop-blur-[1px] transition-opacity"
      />

      <aside
        role="dialog"
        aria-label="Shopping bag"
        className="relative z-10 flex max-h-[88dvh] w-full flex-col rounded-t-3xl border border-border bg-surface shadow-lifted sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none sm:border-l sm:border-t-0 sm:border-r-0 sm:border-b-0"
      >
        <div className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-border sm:hidden" aria-hidden="true" />
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-2">
            {step === "checkout" && (
              <button
                type="button"
                onClick={() => setStep("bag")}
                className="mr-1 flex size-10 items-center justify-center rounded-lg text-secondary hover:bg-surface-muted hover:text-foreground"
                aria-label="Back to bag"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
            )}
            <h2 className="heading text-xl text-foreground">
              {step === "bag"
                ? `Your bag (${count})`
                : step === "checkout"
                  ? "Simple checkout"
                  : placedBatch?.escrowStatus === "pending_payment"
                    ? "Confirming payment"
                    : placedBatch?.escrowStatus === "failed"
                      ? "Payment failed"
                      : "Order confirmed"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="flex size-11 items-center justify-center rounded-lg text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === "receipt" && placedBatch ? (
            <div className="space-y-6 py-4">
              <div
                className={cn(
                  "rounded-xl border border-border p-5",
                  placedBatch.escrowStatus === "failed" ? "bg-danger-soft" : "bg-accent-soft",
                )}
              >
                <p className="text-xs font-medium uppercase tracking-wide text-accent-strong">
                  {placedBatch.orders.length} {placedBatch.orders.length === 1 ? "order" : "orders"} ·{" "}
                  {placedBatch.primaryOrderId.slice(0, 8)}
                </p>
                <p className="heading mt-2 text-2xl text-foreground">
                  {placedBatch.escrowStatus === "pending_payment"
                    ? "Check your phone to approve MoMo"
                    : placedBatch.escrowStatus === "failed"
                      ? "Payment did not complete"
                      : "Payment held safely in escrow"}
                </p>
                <p className="mt-1.5 text-sm text-secondary">
                  {placedBatch.escrowStatus === "pending_payment"
                    ? `We sent a Mobile Money prompt to ${placedBatch.buyerPhone}. This updates automatically once confirmed.`
                    : placedBatch.escrowStatus === "failed"
                      ? "No funds were taken and items have been returned to stock."
                      : "The artisan will prepare your piece and is paid once delivery is confirmed."}
                </p>
              </div>

              <div className="space-y-3 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-secondary">Deliver to</span>
                  <span className="font-medium text-foreground">{placedBatch.deliveryAddress}</span>
                </div>
                {placedBatch.deliveryInstructions && (
                  <div className="space-y-1">
                    <span className="text-secondary">Delivery instructions</span>
                    <RichText
                      html={placedBatch.deliveryInstructions}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                )}
                {placedBatch.buyerPhone && (
                  <div className="flex justify-between">
                    <span className="text-secondary">MoMo contact</span>
                    <span className="font-medium text-foreground">{placedBatch.buyerPhone}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
                  <span className="text-foreground">Total</span>
                  <span className="tabular-nums-price text-foreground">
                    {formatPrice(placedBatch.total, placedBatch.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                <Link
                  href={`/orders/${placedBatch.primaryOrderId}`}
                  onClick={handleClose}
                  className="btn btn-primary w-full"
                >
                  Track primary order
                </Link>
                <Link
                  href="/orders"
                  onClick={handleClose}
                  className="btn btn-secondary w-full"
                >
                  View all orders
                </Link>
                <Link
                  href="/explore"
                  onClick={handleClose}
                  className="btn btn-ghost w-full"
                >
                  Continue browsing
                </Link>
              </div>
            </div>
          ) : step === "receipt" && placedOrder ? (
            <div className="space-y-6 py-4">
              <div className="rounded-xl border border-border bg-accent-soft p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-accent-strong">
                  Receipt · {placedOrder.id}
                </p>
                <p className="heading mt-2 text-2xl text-foreground">
                  Thank you, {placedOrder.buyerName}
                </p>
                <p className="mt-1.5 text-sm text-secondary">
                  Payment is held safely in escrow until your handcraft reaches you.
                </p>
              </div>

              <div className="space-y-3 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-secondary">Deliver to</span>
                  <span className="font-medium text-foreground">{placedOrder.deliveryAddress}</span>
                </div>
                {placedOrder.deliveryInstructions && (
                  <div className="space-y-1">
                    <span className="text-secondary">Delivery instructions</span>
                    <RichText
                      html={placedOrder.deliveryInstructions}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
                    />
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-secondary">Contact</span>
                  <span className="font-medium text-foreground">{placedOrder.buyerPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-secondary">Payment method</span>
                  <span className="font-medium text-foreground">
                    {placedOrder.paymentMethod === "momo" ? "Mobile Money (MoMo)" : "Card"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-base font-semibold">
                  <span className="text-foreground">Total</span>
                  <span className="tabular-nums-price text-foreground">
                    {formatPrice(placedOrder.total, placedOrder.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOpen(true)}
                  className="btn btn-primary w-full"
                >
                  View / Print Invoice
                </button>
                <Link
                  href="/orders"
                  onClick={handleClose}
                  className="btn btn-secondary w-full"
                >
                  View my orders
                </Link>
                <Link
                  href="/explore"
                  onClick={handleClose}
                  className="btn btn-ghost w-full"
                >
                  Continue browsing
                </Link>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-surface-muted text-muted">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="size-6" aria-hidden="true">
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
                  <path d="M3 6h18" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
              </div>
              <p className="mt-4 text-base font-medium text-foreground">Your bag is empty</p>
              <p className="mt-1 max-w-xs text-sm text-secondary">
                Discover hand-woven baskets, wood carvings, Imigongo art, and jewelry from local artisans.
              </p>
              <Link
                href="/explore"
                onClick={handleClose}
                className="btn btn-primary mt-6"
              >
                Explore crafts
              </Link>
            </div>
          ) : step === "bag" ? (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.product.id} className="flex gap-4 py-4 first:pt-0">
                  <Link
                    href={`/product/${item.product.id}`}
                    onClick={handleClose}
                    className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted"
                  >
                    <SafeImage
                      src={item.product.images[0] ? mediaUrl(item.product.images[0]) : null}
                      alt={item.product.title}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/product/${item.product.id}`}
                        onClick={handleClose}
                        className="line-clamp-2 text-sm font-medium text-foreground hover:underline"
                      >
                        {item.product.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeItem(item.product.id)}
                        aria-label={`Remove ${item.product.title}`}
                        className="text-xs text-muted hover:text-danger"
                      >
                        Remove
                      </button>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.product.artisanStoreName || item.product.artisanName ? (
                        <>
                          By{" "}
                          <Link
                            href={`/artisan/${item.product.artisanId}`}
                            onClick={handleClose}
                            className="font-medium text-secondary hover:text-foreground hover:underline"
                          >
                            {item.product.artisanStoreName || item.product.artisanName}
                          </Link>
                          {" · "}
                        </>
                      ) : null}
                      {item.product.productType === "made_to_order"
                        ? `Made to order · ~${item.product.productionTimeDays || 7}d`
                        : "Ready to ship"}
                      {item.product.sku ? (
                        <>
                          {" · "}
                          <span className="font-mono uppercase">SKU {item.product.sku}</span>
                        </>
                      ) : null}
                    </p>
                    {item.note && (
                      <p className="mt-1 text-xs italic text-secondary">
                        Note: {stripHtml(item.note)}
                      </p>
                    )}
                    <div className="mt-3 flex items-center justify-between">
                      {(() => {
                        const isRtsItem = item.product.productType === "ready_to_ship";
                        const maxQty =
                          isRtsItem &&
                          typeof item.product.quantityAvailable === "number" &&
                          item.product.quantityAvailable > 0
                            ? item.product.quantityAvailable
                            : isRtsItem
                              ? 20
                              : 1;
                        return (
                          <div className="inline-flex items-center rounded-lg border border-border bg-background">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="flex size-10 items-center justify-center text-secondary hover:text-foreground"
                            >
                              −
                            </button>
                            <span className="tabular-nums-price w-8 text-center text-xs font-medium text-foreground">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= maxQty}
                              onClick={() =>
                                updateQuantity(item.product.id, Math.min(maxQty, item.quantity + 1))
                              }
                              aria-label="Increase quantity"
                              className="flex size-10 items-center justify-center text-secondary hover:text-foreground disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        );
                      })()}
                      <p className="tabular-nums-price text-sm font-semibold text-foreground">
                        {formatPrice(
                          item.product.priceAmount * item.quantity,
                          item.product.priceCurrency,
                        )}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <form id="simple-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
              {!isLiveBackendCheckout && (
                <div>
                  <label className="field-label" htmlFor="bag-name">
                    Full name
                  </label>
                  <input
                    id="bag-name"
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="e.g. Diane Uwase"
                    className="field w-full"
                    required
                  />
                </div>
              )}

              {(primaryCurrency === "RWF" || !isLiveBackendCheckout) && (
                <div>
                  <label className="field-label" htmlFor="bag-phone">
                    Phone / MoMo number
                  </label>
                  <input
                    id="bag-phone"
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    placeholder="e.g. 0788 123 456"
                    className="field w-full"
                    required
                  />
                </div>
              )}

              <div>
                <label className="field-label" htmlFor="bag-address">
                  Delivery address
                </label>
                <input
                  id="bag-address"
                  type="text"
                  maxLength={300}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="e.g. Kimihurura, Kigali — street, house or landmark"
                  className="field w-full"
                  required
                />
                {user && (
                  <label
                    htmlFor="save-bag-address"
                    className="mt-2.5 flex min-h-[40px] cursor-pointer items-start gap-2.5 select-none"
                  >
                    <input
                      id="save-bag-address"
                      type="checkbox"
                      checked={saveAddressToAccount}
                      onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                      className="mt-0.5 size-4 shrink-0 rounded border-border accent-accent"
                    />
                    <span className="text-xs leading-5 text-secondary">
                      <span className="font-medium text-foreground">Save to my account</span>
                      {" — "}reuse this delivery location on future orders.
                    </span>
                  </label>
                )}
              </div>

              <div>
                <label className="field-label" htmlFor="bag-delivery-instructions">
                  Delivery instructions (optional)
                </label>
                <RichTextEditor
                  id="bag-delivery-instructions"
                  ariaLabel="Custom delivery instructions"
                  compact
                  value={deliveryInstructions}
                  onChange={setDeliveryInstructions}
                  placeholder="Gate code, nearby landmark, preferred delivery hours, or fragile/gift notes..."
                />
                <p className="mt-1.5 text-xs text-muted">
                  Shared with the artisan &amp; courier for drop-off coordination.
                </p>
              </div>

              {isLiveBackendCheckout ? (
                <div className="rounded-xl border border-border bg-background p-3.5 text-xs text-secondary">
                  <p className="font-medium text-foreground">
                    {primaryCurrency === "RWF"
                      ? "Payment via Mobile Money (MTN MoMo / Airtel)"
                      : "Payment via Card (Pesapal)"}
                  </p>
                  <p className="mt-0.5">
                    {primaryCurrency === "RWF"
                      ? "You'll receive a MoMo prompt on your phone to place funds in escrow."
                      : "You'll be redirected to Pesapal's secure card checkout."}
                  </p>
                </div>
              ) : (
                <div>
                  <span className="field-label">Payment method</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: "momo", label: "Mobile Money", sub: "MTN MoMo / Airtel" },
                        { id: "card", label: "Card", sub: "Visa / Mastercard" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={cn(
                          "rounded-xl border p-3 text-left transition-colors",
                          paymentMethod === opt.id
                            ? "border-accent bg-accent-soft"
                            : "border-border bg-background hover:border-foreground/30",
                        )}
                      >
                        <span className="block text-sm font-medium text-foreground">{opt.label}</span>
                        <span className="block text-xs text-muted">{opt.sub}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && <p className="text-sm text-danger">{error}</p>}
            </form>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && step !== "receipt" && (
          <div className="border-t border-border bg-background px-6 py-5">
            {hasMixedCurrencies ? (
              <div className="space-y-2 text-sm">
                {groupedTotals.map((group) => (
                  <div key={group.currency} className="flex justify-between font-medium text-foreground">
                    <span>{group.currency} items total</span>
                    <span className="tabular-nums-price">{formatPrice(group.total, group.currency)}</span>
                  </div>
                ))}
                <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
                  Your bag contains both RWF and USD items. Please check out one currency at a time.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-secondary">
                  <span>Subtotal</span>
                  <span className="tabular-nums-price">{formatPrice(subtotal, primaryCurrency)}</span>
                </div>
                <div className="flex justify-between text-secondary">
                  <span>Delivery</span>
                  <span className="tabular-nums-price">
                    {deliveryFee > 0 ? formatPrice(deliveryFee, primaryCurrency) : "Free"}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-2.5 text-base font-semibold text-foreground">
                  <span>Total</span>
                  <span className="tabular-nums-price">{formatPrice(total, primaryCurrency)}</span>
                </div>
              </div>
            )}

            {step === "bag" ? (
              <button
                type="button"
                disabled={hasMixedCurrencies}
                onClick={handleCheckoutStep}
                className="btn btn-primary mt-4 w-full"
              >
                {firebaseConfigured && !firebaseUser && hasBackendItems
                  ? "Sign in to checkout"
                  : "Checkout"}
              </button>
            ) : (
              <button
                type="submit"
                form="simple-checkout-form"
                disabled={hasMixedCurrencies || submitting}
                className="btn btn-primary mt-4 w-full"
              >
                {submitting
                  ? "Starting payment..."
                  : primaryCurrency === "USD" && isLiveBackendCheckout
                    ? `Continue to card · ${formatPrice(total, primaryCurrency)}`
                    : `Confirm order · ${formatPrice(total, primaryCurrency)}`}
              </button>
            )}
            <p className="mt-2.5 text-center text-xs text-muted">
              Escrow protected — artisans are paid once your piece arrives.
            </p>
          </div>
        )}
      </aside>

      {placedOrder && (
        <DocumentModal
          open={invoiceOpen}
          title={`Invoice · ${placedOrder.id}`}
          onClose={() => setInvoiceOpen(false)}
        >
          <InvoiceSheet invoice={invoiceFromLocalOrder(placedOrder, "buyer")} />
        </DocumentModal>
      )}
    </div>
  );
}
