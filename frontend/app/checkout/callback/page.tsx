"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { formatPrice } from "@/lib/api";
import { useSession } from "@/components/SessionContext";
import { fetchOrder } from "@/lib/orders";
import type { BatchOrderSummary, Order } from "@/types";
import { cn } from "@/lib/cn";

const POLL_INTERVAL_MS = 4000;

function AwaitingPulse() {
  return (
    <div className="mt-8 flex flex-col items-center gap-4">
      <span className="relative flex size-11 items-center justify-center">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-30" />
        <span className="relative inline-flex size-4 rounded-full bg-accent" />
      </span>
      <p className="text-sm text-secondary">This usually takes a few seconds — hang tight.</p>
    </div>
  );
}

export default function CheckoutCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string; OrderTrackingId?: string; OrderMerchantReference?: string }>;
}) {
  const { firebaseUser: user, openAuthSheet } = useSession();
  const [orderId, setOrderId] = useState<string | null | undefined>(undefined);
  const [order, setOrder] = useState<Order | null>(null);
  const [batchOrders, setBatchOrders] = useState<BatchOrderSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const search = await searchParams;
      if (cancelled) return;
      // Pesapal redirects back with OrderTrackingId; we locate the order by our own orderId.
      const cleaned = search.orderId?.trim() ?? "";
      setOrderId(cleaned.length > 0 ? cleaned : null);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Poll the order until payment settles (IPN updates escrowStatus server-side).
  useEffect(() => {
    if (!orderId || settled || !user) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const detail = await fetchOrder(orderId);
        if (cancelled) return;
        setOrder(detail.order);
        if (detail.batchOrders) setBatchOrders(detail.batchOrders);
        if (detail.order.escrowStatus !== "pending_payment") {
          setSettled(true);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Waiting for payment confirmation...");
      }
    };
    void tick();
    const interval = setInterval(() => void tick(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [orderId, settled, user]);

  const success = order && (order.escrowStatus === "held" || order.escrowStatus === "released");
  const chargedAmount = order
    ? batchOrders.length > 1 && typeof order.cartBatchTotal === "number"
      ? order.cartBatchTotal
      : order.totalPaid
    : 0;

  return (
    <div className="container-page flex justify-center py-16 pb-24">
      <div className="card w-full max-w-lg p-8 text-center">
        {!user ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Finishing up</h1>
            <p className="mt-2 text-sm text-secondary">
              Sign in to confirm your payment status.
            </p>
            <button
              type="button"
              onClick={() => openAuthSheet("buyer")}
              className="btn btn-primary mt-5 w-full"
            >
              Sign in
            </button>
          </>
        ) : orderId === null ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Missing order reference
            </h1>
            <p className="mt-3 text-sm text-secondary">
              We couldn&apos;t find an order ID in this payment link. Check your orders list to confirm status.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Link href="/orders" className="btn btn-primary">
                View my orders
              </Link>
              <Link href="/explore" className="btn btn-secondary">
                Keep exploring
              </Link>
            </div>
          </>
        ) : error && !order ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              We can&apos;t find your order
            </h1>
            <p className="mt-3 text-sm text-secondary">{error}</p>
            <Link href="/explore" className="btn btn-primary mt-8">
              Keep exploring
            </Link>
          </>
        ) : success ? (
          <>
            <p className="eyebrow text-success">Payment confirmed</p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
              Thank you for your purchase
            </h1>
            <p className="mt-3 text-sm leading-6 text-secondary">
              {order && (
                <>
                  You paid{" "}
                  <span className="font-semibold text-foreground">
                    {formatPrice(chargedAmount, order.currency)}
                  </span>
                  {batchOrders.length > 1 ? ` across ${batchOrders.length} bag items` : ""}. The artisan will be paid once delivery is confirmed.
                </>
              )}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href={`/orders/${order.id}`} className="btn btn-primary">
                Track your order
              </Link>
              {batchOrders.length > 1 && (
                <Link href="/orders" className="btn btn-secondary">
                  View all bag orders
                </Link>
              )}
            </div>
          </>
        ) : order && order.escrowStatus === "failed" ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Payment failed
            </h1>
            <p className="mt-3 text-sm text-secondary">
              Your card payment was not completed and the item is back on the market.
            </p>
            <Link href="/explore" className="btn btn-primary mt-8">
              Keep exploring
            </Link>
          </>
        ) : (
          <>
            <p className="eyebrow text-accent-strong">Confirming payment</p>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
              Finishing up
            </h1>
            <p className={cn("mt-3 text-sm leading-6 text-secondary", "max-w-sm mx-auto")}>
              Your card payment is being confirmed.
            </p>
            <AwaitingPulse />
          </>
        )}
      </div>
    </div>
  );
}
