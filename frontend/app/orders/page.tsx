"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { stripHtml } from "@/lib/html";
import {
  getLocalOrders,
  updateLocalOrderStatus,
  type LocalOrder,
} from "@/lib/localMarket";
import { fetchMyOrders } from "@/lib/orders";
import { invoiceFromLocalOrder, type InvoiceData } from "@/lib/invoices";
import { DocumentModal } from "@/components/documents/DocumentModal";
import { InvoiceSheet } from "@/components/documents/InvoiceDocument";
import { useSession } from "@/components/SessionContext";
import type { DashboardOrder } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { RichText } from "@/components/ui/RichText";
import { SafeImage } from "@/components/ui/SafeImage";
import { useToast } from "@/components/ui/Toast";

function formatDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function BuyerOrdersPage() {
  const { toast } = useToast();
  const { user, firebaseUser, openAuthSheet } = useSession();

  const [localOrders, setLocalOrders] = useState<LocalOrder[]>([]);
  const [apiOrders, setApiOrders] = useState<DashboardOrder[]>([]);
  const [loadingApi, setLoadingApi] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [activeInvoice, setActiveInvoice] = useState<InvoiceData | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate bag orders from localStorage when signed out
    setLocalOrders(firebaseUser ? [] : getLocalOrders());
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadingApi(true);
      setApiError(null);
      return fetchMyOrders()
        .then((rows) => {
          if (!cancelled) setApiOrders(rows);
        })
        .catch((err) => {
          if (!cancelled) {
            setApiOrders([]);
            setApiError(err instanceof Error ? err.message : "Could not load your orders.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingApi(false);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, retryTick]);

  const handleConfirmDelivery = (orderId: string) => {
    const updated = updateLocalOrderStatus(orderId, "delivered");
    if (!updated) return;
    setLocalOrders(getLocalOrders());
    toast({
      title: "Delivery confirmed",
      description: `Payment for ${orderId} has been released to the artisan.`,
    });
  };

  const visibleApiOrders = firebaseUser ? apiOrders : [];
  const visibleApiError = firebaseUser ? apiError : null;
  const totalCount = localOrders.length + visibleApiOrders.length;

  return (
    <div className="container-page max-w-4xl py-8 pb-24 sm:py-12 lg:pb-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">My Orders</h1>
          <p className="mt-1 text-sm text-muted">
            Track handcrafts in production, delivery progress, and escrow payouts.
          </p>
        </div>
        <Link href="/explore" className="btn btn-secondary min-h-[42px] px-4 text-sm">
          Browse crafts
        </Link>
      </div>

      {visibleApiError ? (
        <div className="mt-6 card flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <span>{visibleApiError}</span>
          <button
            type="button"
            onClick={() => {
              setApiError(null);
              setRetryTick((n) => n + 1);
            }}
            className="btn btn-secondary min-h-[36px] px-3 text-xs"
          >
            Retry
          </button>
        </div>
      ) : loadingApi && totalCount === 0 ? (
        <div className="mt-6 space-y-3">
          <div className="skeleton h-28 w-full rounded-xl" />
          <div className="skeleton h-28 w-full rounded-xl" />
        </div>
      ) : totalCount === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon="inbox"
            title="No orders yet"
            description={
              user
                ? "Pieces you order from your bag appear here so you can track delivery and release payment."
                : "Sign in to sync past orders or place an order directly from your shopping bag."
            }
          >
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/explore" className="btn btn-primary">
                Discover crafts
              </Link>
              {!user && (
                <button
                  type="button"
                  onClick={() => openAuthSheet("buyer")}
                  className="btn btn-secondary"
                >
                  Sign in
                </button>
              )}
            </div>
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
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
                  const creatorLabel =
                    item.storeName || item.artisanName || order.storeName || order.artisanName;
                  const creatorId = item.artisanId || order.artisanId;
                  return (
                    <li key={`${item.productId}-${i}`} className="flex items-center gap-3">
                      <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface-muted">
                        <SafeImage
                          src={item.image ? mediaUrl(item.image) : null}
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
                              <span className="font-mono uppercase">SKU {item.sku}</span>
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

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-border pt-3.5">
                <button
                  type="button"
                  onClick={() => setActiveInvoice(invoiceFromLocalOrder(order, "buyer"))}
                  className="btn btn-secondary min-h-[42px] px-4 text-xs"
                >
                  Invoice
                </button>
                {order.status !== "delivered" && (
                  <button
                    type="button"
                    onClick={() => handleConfirmDelivery(order.id)}
                    className="btn btn-primary min-h-[42px] px-4 text-xs"
                  >
                    Confirm delivery &amp; release payment
                  </button>
                )}
              </div>
            </li>
          ))}

          {visibleApiOrders.map((order) => (
            <li key={order.id} className="card p-5">
              <Link
                href={`/orders/${order.id}`}
                className="flex items-center justify-between gap-4 hover:opacity-85"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {order.product?.title ?? "Handcraft order"}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {order.product?.artisanStoreName || order.product?.artisanName ? (
                      <>
                        By {order.product?.artisanStoreName || order.product?.artisanName}
                        {" · "}
                      </>
                    ) : null}
                    {order.product?.sku ? (
                      <>
                        <span className="font-mono uppercase">SKU {order.product.sku}</span>
                        {" · "}
                      </>
                    ) : null}
                    {formatDate(order.createdAt)} · {order.escrowStatus.replaceAll("_", " ")}
                    {order.cartCheckoutId ? " · Bag checkout" : ""}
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
