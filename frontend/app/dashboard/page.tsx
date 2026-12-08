"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User as FirebaseUser } from "firebase/auth";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { observeAuthState } from "@/lib/firebase";
import {
  getLocalOrders,
  updateLocalOrderStatus,
  type LocalOrder,
} from "@/lib/localMarket";
import { fetchMyOrders, fetchSalesOrders } from "@/lib/orders";
import { fetchMyListings } from "@/lib/products";
import type { DashboardOrder, Product } from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";

function formatDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const LOCAL_STATUS_LABEL: Record<LocalOrder["status"], string> = {
  confirmed: "Confirmed · In escrow",
  in_production: "Being crafted · In escrow",
  delivered: "Delivered · Released",
};

export default function DashboardPage() {
  const { toast } = useToast();
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [localOrders, setLocalOrders] = useState<LocalOrder[]>([]);
  const [listings, setListings] = useState<Product[]>([]);
  const [sales, setSales] = useState<DashboardOrder[]>([]);
  const [purchases, setPurchases] = useState<DashboardOrder[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate local orders on mount
    setLocalOrders(getLocalOrders());
    void fetchMyListings().then(setListings).catch(() => {});
  }, []);

  useEffect(() => {
    return observeAuthState((nextUser) => setUser(nextUser));
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!user) return;
    void Promise.all([
      fetchSalesOrders().catch(() => [] as DashboardOrder[]),
      fetchMyOrders().catch(() => [] as DashboardOrder[]),
    ]).then(([salesData, purchasesData]) => {
      if (cancelled) return;
      setSales(salesData);
      setPurchases(purchasesData);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleConfirmDelivery = (orderId: string) => {
    const updated = updateLocalOrderStatus(orderId, "delivered");
    if (!updated) return;
    setLocalOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    toast({
      title: "Delivery confirmed",
      description: `Escrow funds for ${orderId} have been released to the artisan.`,
    });
  };

  return (
    <div className="container-page max-w-4xl py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">
            My Orders & Studio
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track your craft purchases and manage pieces you&apos;ve listed.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/sell/my-listings" className="btn btn-secondary">
            My listings ({listings.filter((l) => l.status !== "removed").length})
          </Link>
          <Link href="/sell/new" className="btn btn-primary">
            Sell a craft
          </Link>
        </div>
      </div>

      {/* Placed Bag Orders */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Your orders
          </h2>
          <Link href="/explore" className="text-xs font-medium text-accent hover:underline">
            Browse more crafts →
          </Link>
        </div>

        {localOrders.length === 0 && purchases.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon="inbox"
              title="No orders yet"
              description="Add any craft to your bag to place an order. Payments stay protected until delivery."
            >
              <Link href="/explore" className="btn btn-primary">
                Discover crafts
              </Link>
            </EmptyState>
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {localOrders.map((order) => (
              <li key={order.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
                  <div>
                    <p className="text-xs font-medium text-muted">
                      {order.id} · {formatDate(order.createdAt)} ·{" "}
                      {order.paymentMethod === "momo" ? "Mobile Money" : "Card"}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-foreground">
                      {LOCAL_STATUS_LABEL[order.status]}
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
                          className="h-12 w-14 shrink-0 rounded-lg border border-border object-cover"
                        />
                      ) : (
                        <div className="h-12 w-14 shrink-0 rounded-lg bg-surface-muted" />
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

            {purchases.map((order) => (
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
      </section>

      {/* Signed-in Seller Sales (when available) */}
      {sales.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Studio sales
          </h2>
          <ul className="mt-4 space-y-3">
            {sales.map((order) => (
              <li key={order.id} className="card p-5">
                <Link
                  href={`/orders/${order.id}`}
                  className="flex items-center justify-between gap-4 hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {order.product?.title ?? "Craft sale"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatDate(order.createdAt)}
                      {order.buyer?.name ? ` · ${order.buyer.name}` : ""}
                    </p>
                  </div>
                  <p className="tabular-nums-price shrink-0 text-sm font-semibold text-foreground">
                    {formatPrice(order.totalPaid, order.currency)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
