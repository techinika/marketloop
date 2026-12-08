"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";

import { formatPrice, isInlineMedia } from "@/lib/publicApi";
import { useSession } from "@/components/SessionContext";
import { acceptBid, fetchProduct, fetchArtisanBids } from "@/lib/products";
import type { Product, ArtisanBidRow } from "@/types";
import { useToast } from "@/components/ui/Toast";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListRowSkeleton } from "@/components/ui/Skeleton";
import { RatingBadge } from "@/components/ui/Rating";

export function ArtisanBidsManager() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { toast } = useToast();

  const { firebaseUser: user, openAuthSheet } = useSession();
  const [product, setProduct] = useState<Product | null>(null);
  const [bids, setBids] = useState<ArtisanBidRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!user) {
        setProduct(null);
        setBids(null);
        return;
      }
      setError(null);
      try {
        const detail = await fetchProduct(id);
        const rows = await fetchArtisanBids(id);
        if (cancelled) return;
        setProduct(detail.product);
        setBids(rows);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load offers");
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [user, id]);

  const handleAccept = async (bidId: string) => {
    setBusyId(bidId);
    setError(null);
    try {
      const { product: updatedProduct, checkout } = await acceptBid(bidId);
      setProduct(updatedProduct);
      setBids([]);
      toast({
        title: "Offer accepted",
        description: `${formatPrice(checkout.amount, checkout.currency)} — the item is reserved while the customer pays.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to accept offer");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-3xl">
      <Link
        href="/dashboard?tab=products"
        className="text-sm font-medium text-secondary transition-colors hover:text-foreground"
      >
        &larr; Products &amp; Stock
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {product ? product.title : "Offers"}
      </h1>
      {product && (
        <p className="mt-1 text-sm text-secondary">
          {product.isBiddingEnabled ? "Bidding" : "Direct sale"} ·{" "}
          <span className="font-medium text-foreground">
            {formatPrice(product.priceAmount, product.priceCurrency)}
          </span>
        </p>
      )}

      {!user ? (
        <div className="mt-8">
          <EmptyState
            icon="inbox"
            title="Sign in to manage offers"
            description="You need to sign in to accept offers on your listing."
          >
            <button
              type="button"
              onClick={() => openAuthSheet("seller")}
              className="btn btn-primary"
            >
              Sign in
            </button>
          </EmptyState>
        </div>
      ) : bids === null ? (
        <div className="mt-8 flex flex-col gap-4">
          <ListRowSkeleton />
          <ListRowSkeleton />
        </div>
      ) : product?.status === "reserved" ? (
        <div className="card mt-6 bg-warning-soft p-4 text-sm text-warning">
          This item is reserved. The customer has time to pay; it will return to active if they
          don&apos;t.
        </div>
      ) : bids.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon="search"
            title="No active offers"
            description="When customers make offers on this listing, they'll appear here sorted by amount."
          />
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {bids.map((bid, index) => (
            <li key={bid.id} className="card flex items-center gap-4 p-4 transition-shadow hover:shadow-lifted">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">
                {index + 1}
              </span>
              {bid.buyer.photoUrl ? (
                <Image
                  src={bid.buyer.photoUrl}
                  alt={bid.buyer.name}
                  width={44}
                  height={44}
                  unoptimized={isInlineMedia(bid.buyer.photoUrl)}
                  className="size-11 shrink-0 rounded-full border border-border object-cover"
                />
              ) : (
                <div className="size-11 shrink-0 rounded-full bg-accent-soft" />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{bid.buyer.name}</span>
                  <RatingBadge avgRating={bid.buyer.avgRating} ratingCount={bid.buyer.ratingCount} />
                </p>
                <p className="text-base font-semibold text-foreground">
                  {formatPrice(bid.amount, bid.currency)}
                </p>
                <p className="text-xs text-muted">
                  {new Date(bid.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAccept(bid.id)}
                disabled={busyId === bid.id}
                className="btn btn-primary shrink-0"
              >
                {busyId === bid.id ? "Accepting..." : "Accept"}
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}
    </div>
  );
}
