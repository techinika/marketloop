"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { categoryToSlug } from "@/lib/categoryMeta";
import {
  fetchMyBid,
  fetchBidSummary,
  fetchProduct,
  placeBid,
  withdrawBid,
} from "@/lib/products";
import type { Bid, BidSummary, ProductDetail as ProductDetailData } from "@/types";
import { cn } from "@/lib/cn";
import { useCart } from "@/components/CartContext";
import { useSession } from "@/components/SessionContext";
import { useToast } from "@/components/ui/Toast";
import { ProductDetailSkeleton } from "@/components/ui/Skeleton";
import { RatingBadge } from "@/components/ui/Rating";
import { RichText } from "@/components/ui/RichText";
import { SafeImage } from "@/components/ui/SafeImage";

export function ProductDetail({
  initial = null,
  serverNotFound = false,
}: {
  /** Server-rendered product data; the client skips its initial fetch when present. */
  initial?: { productDetail: ProductDetailData; bidSummary: BidSummary | null } | null;
  serverNotFound?: boolean;
}) {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const { user, firebaseUser, openAuthSheet } = useSession();
  const { toast } = useToast();
  const hydrated = useRef(false);

  const [data, setData] = useState<ProductDetailData | null>(initial?.productDetail ?? null);
  const [summary, setSummary] = useState<BidSummary | null>(initial?.bidSummary ?? null);
  const [myBid, setMyBid] = useState<Bid | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [customNote, setCustomNote] = useState("");
  const [notFound, setNotFound] = useState(serverNotFound);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(
    initial?.bidSummary?.highestBid ? String(initial.bidSummary.highestBid) : "",
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (serverNotFound) return;
    let cancelled = false;
    const run = async () => {
      if (!hydrated.current && initial?.productDetail) {
        hydrated.current = true;
        return;
      }
      hydrated.current = true;
      setError(null);
      setNotFound(false);
      setData(null);
      setSelectedImage(0);
      setQuantity(1);
      setCustomNote("");
      try {
        const res = await fetchProduct(id);
        if (cancelled) return;
        setData(res);
        const bidSummary = res.product.isBiddingEnabled
          ? await fetchBidSummary(id)
          : null;
        if (cancelled) return;
        setSummary(bidSummary);
        setAmount(bidSummary?.highestBid ? String(bidSummary.highestBid) : "");
      } catch {
        if (cancelled) return;
        setNotFound(true);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [id, initial, serverNotFound]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!firebaseUser || !data?.product.isBiddingEnabled) {
        setMyBid(null);
        return;
      }
      try {
        const bid = await fetchMyBid(data.product.id);
        if (!cancelled) setMyBid(bid);
      } catch {
        if (!cancelled) setMyBid(null);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, data]);

  const handleSubmitBid = async () => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const bid = await placeBid(data.product.id, Number(amount));
      setMyBid(bid);
      const bidSummary = await fetchBidSummary(data.product.id);
      setSummary(bidSummary);
      toast({
        title: myBid ? "Offer updated" : "Offer placed",
        description: `${formatPrice(bid.amount, bid.currency)} is your offer on ${data.product.title}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place offer");
    } finally {
      setBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!data || !myBid) return;
    setBusy(true);
    setError(null);
    try {
      await withdrawBid(myBid.id);
      setMyBid(null);
      const bidSummary = await fetchBidSummary(data.product.id);
      setSummary(bidSummary);
      toast({ title: "Offer withdrawn", variant: "info" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to withdraw offer");
    } finally {
      setBusy(false);
    }
  };

  if (notFound && !data) {
    return null;
  }

  if (!data) {
    return <ProductDetailSkeleton />;
  }

  const { product, artisan } = data;
  const images = Array.isArray(product.images) ? product.images : [];
  const image = images[selectedImage];
  // Permanent creator attribution regardless of reservation/purchase state.
  const creatorStudio =
    artisan?.storeName?.trim() ||
    product.artisanStoreName?.trim() ||
    artisan?.name?.trim() ||
    product.artisanName?.trim() ||
    "Artisan Studio";
  const creatorPerson = artisan?.name?.trim() || product.artisanName?.trim() || creatorStudio;
  const isOwn = user !== null && product.artisanId === user.uid;
  const isRts = product.productType === "ready_to_ship";
  const maxStock =
    isRts && typeof product.quantityAvailable === "number" && product.quantityAvailable > 0
      ? product.quantityAvailable
      : 99;
  const isSoldOut =
    product.status === "sold_out" || (isRts && (product.quantityAvailable ?? 0) <= 0);
  const isMtoPaused = product.productType === "made_to_order" && product.acceptingOrders === false;
  const isBuyable =
    product.status === "active" &&
    !product.isBiddingEnabled &&
    !isOwn &&
    !isSoldOut &&
    !isMtoPaused;
  const isBiddable = product.status === "active" && product.isBiddingEnabled && !isOwn;
  const reservedByMe =
    product.status === "reserved" && user !== null && product.reservedBy === user.uid;

  const availabilityLabel = isSoldOut
    ? "Sold out"
    : isMtoPaused
      ? "Currently booked"
      : product.productType === "made_to_order"
        ? `Made to order · ~${product.productionTimeDays || 7} days`
        : typeof product.quantityAvailable === "number" && product.quantityAvailable > 0
          ? `Ready to ship · ${product.quantityAvailable} available`
          : "Ready to ship";

  const handleAddToBag = () => {
    addItem(product, quantity, customNote.trim() || undefined);
    toast({
      title: "Added to bag",
      description: `${quantity} × ${product.title}`,
    });
  };

  const handleBuyNow = () => {
    addItem(product, quantity, customNote.trim() || undefined);
    openCart();
  };

  return (
    <div className="container-page py-8 pb-24 sm:py-12 lg:pb-16">
      {!initial && (
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-muted">
          <Link href="/explore" className="hover:text-foreground">
            Discover
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/c/${categoryToSlug(product.category)}`} className="hover:text-foreground">
            {product.category}
          </Link>
        </nav>
      )}

      <div className="grid gap-10 lg:grid-cols-[1.15fr_0.95fr] lg:items-start lg:gap-14">
        {/* Gallery */}
        <div className="fade-in-up">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-surface-muted">
            <SafeImage
              src={image ? mediaUrl(image) : null}
              alt={product.title}
              fill
              sizes="(max-width: 1024px) 100vw, 55vw"
              priority
              className="object-cover"
              fallbackLabel={product.category}
            />
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
              {images.map((key, index) => {
                const thumbSrc = mediaUrl(key);
                return (
                  <button
                    key={`${key}-${index}`}
                    type="button"
                    onClick={() => setSelectedImage(index)}
                    aria-label={`View image ${index + 1}`}
                    className={cn(
                      "relative size-16 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity",
                      index === selectedImage
                        ? "border-accent opacity-100"
                        : "border-border opacity-70 hover:opacity-100",
                    )}
                  >
                    <SafeImage
                      src={thumbSrc}
                      alt=""
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
          {product.videoUrl && (
            <video
              src={mediaUrl(product.videoUrl)}
              controls
              className="mt-4 w-full rounded-xl border border-border bg-surface"
            />
          )}
        </div>

        {/* Sticky Purchase & Details Panel */}
        <div className="flex flex-col gap-6 lg:sticky lg:top-24">
          <div>
            <p className="eyebrow">
              {product.category}
              {product.region ? ` · ${product.region}` : ""}
              {` · ${availabilityLabel}`}
            </p>
            <h1 className="heading mt-2 text-2xl text-foreground sm:text-3xl">
              {product.title}
            </h1>
            <p className="mt-1.5 text-sm text-secondary">
              Created by{" "}
              <Link
                href={`/artisan/${product.artisanId}`}
                className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
              >
                {creatorStudio}
              </Link>
              {creatorPerson !== creatorStudio ? ` (${creatorPerson})` : ""}
            </p>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <p className="tabular-nums-price text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {formatPrice(product.priceAmount, product.priceCurrency)}
              </p>
              <span className="text-xs text-muted">
                {product.deliveryFee > 0 && product.deliveryFeePayer === "buyer"
                  ? `+ ${formatPrice(product.deliveryFee, product.priceCurrency)} delivery`
                  : "Free delivery"}
              </span>
            </div>
          </div>

          {/* Primary Purchase / Bag Card */}
          <div className="card p-6">
            {isOwn ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-secondary">This is your craft listing.</p>
                <div className="flex flex-wrap gap-2.5">
                  <Link href="/dashboard?tab=products" className="btn btn-primary flex-1">
                    Manage listing
                  </Link>
                  {product.isBiddingEnabled && (
                    <Link
                      href={`/sell/my-listings/${product.id}/bids`}
                      className="btn btn-secondary flex-1"
                    >
                      View offers
                    </Link>
                  )}
                </div>
              </div>
            ) : reservedByMe ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/checkout/${product.id}?amount=${encodeURIComponent(
                      product.reservedAmount ?? product.priceAmount,
                    )}&currency=${encodeURIComponent(
                      product.reservedCurrency ?? product.priceCurrency,
                    )}`,
                  )
                }
                className="btn btn-primary w-full"
              >
                Continue to checkout
              </button>
            ) : isBuyable ? (
              <div className="flex flex-col gap-4">
                {isRts && (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-foreground">Quantity</span>
                    <div className="inline-flex items-center rounded-lg border border-border bg-background">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="flex size-9 items-center justify-center text-secondary hover:text-foreground"
                      >
                        −
                      </button>
                      <span className="tabular-nums-price w-9 text-center text-sm font-medium text-foreground">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                        aria-label="Increase quantity"
                        className="flex size-9 items-center justify-center text-secondary hover:text-foreground"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}

                {(product.productType === "made_to_order" || product.isCustomizable) && (
                  <div>
                    <label className="field-label" htmlFor="craft-note">
                      Custom note for the artisan (optional)
                    </label>
                    <input
                      id="craft-note"
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Preferred colors, size, or initials..."
                      className="field w-full"
                    />
                  </div>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleAddToBag}
                    className="btn btn-primary w-full"
                  >
                    Add to bag
                  </button>
                  <button
                    type="button"
                    onClick={handleBuyNow}
                    className="btn btn-secondary w-full"
                  >
                    Buy now
                  </button>
                </div>
                <p className="text-center text-xs text-muted">
                  Escrow protected — {creatorStudio} is paid once your piece arrives.
                </p>
              </div>
            ) : isBiddable ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
                  <p className="text-sm text-secondary">
                    {summary && summary.bidCount > 0 ? "Highest offer" : "No offers yet"}
                  </p>
                  <div className="text-right">
                    {summary && summary.bidCount > 0 ? (
                      <p className="tabular-nums-price text-lg font-semibold text-accent-strong">
                        {formatPrice(summary.highestBid ?? 0, summary.currency)}
                      </p>
                    ) : (
                      <p className="text-sm text-muted">Make the first offer</p>
                    )}
                  </div>
                </div>

                {user ? (
                  <div className="flex flex-col gap-2">
                    <label className="field-label">
                      Your offer ({product.priceCurrency})
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="1"
                        step="any"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="field w-full"
                        placeholder={`e.g. ${product.priceAmount}`}
                      />
                      <button
                        type="button"
                        onClick={handleSubmitBid}
                        disabled={busy || !amount || Number(amount) <= 0}
                        className="btn btn-primary shrink-0"
                      >
                        {myBid ? "Update" : "Offer"}
                      </button>
                    </div>
                    {myBid && (
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-secondary">
                          Your current offer:{" "}
                          <span className="tabular-nums-price font-semibold text-foreground">
                            {formatPrice(myBid.amount, myBid.currency)}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={handleWithdraw}
                          disabled={busy}
                          className="btn btn-danger-ghost h-8 px-3 text-sm"
                        >
                          Withdraw
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthSheet("buyer")}
                    className="btn btn-secondary min-h-[44px] w-full"
                  >
                    Sign in to make an offer
                  </button>
                )}
              </div>
            ) : (
              <p className="text-sm text-secondary">
                {isSoldOut
                  ? "This craft is currently sold out."
                  : isMtoPaused
                    ? "This artisan is currently fully booked for new commissions."
                    : "This piece has been commissioned or reserved."}
              </p>
            )}

            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
          </div>

          {/* Description & Craft Specifications */}
          <section className="border-t border-border pt-5">
            <h2 className="eyebrow">About this craft</h2>
            <RichText html={product.description ?? ""} className="mt-2.5 text-sm leading-6 text-secondary" />
            {(product.materials?.length || product.conditionNote || product.sku) && (
              <dl className="mt-4 grid gap-2 rounded-xl border border-border bg-surface p-4 text-xs">
                {product.sku && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">SKU / Reference</dt>
                    <dd className="font-mono font-medium text-foreground tabular-nums-price">
                      {product.sku}
                    </dd>
                  </div>
                )}
                {product.materials && product.materials.length > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Materials</dt>
                    <dd className="text-right font-medium text-foreground">
                      {product.materials.join(", ")}
                    </dd>
                  </div>
                )}
                {product.conditionNote && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Craftsmanship note</dt>
                    <dd className="text-right font-medium text-foreground">
                      {product.conditionNote}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          {/* Creator Provenance Portfolio Card */}
          <Link
            href={`/artisan/${product.artisanId}`}
            className="card-interactive flex items-center gap-3.5 p-4"
          >
            {artisan.photoUrl ? (
              <div className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border bg-surface-muted">
                <SafeImage
                  src={mediaUrl(artisan.photoUrl)}
                  alt={creatorStudio}
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-accent-soft text-sm font-semibold text-accent-strong">
                {creatorStudio.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                Creator Portfolio
              </p>
              <p className="truncate text-sm font-semibold text-foreground">{creatorStudio}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                <RatingBadge avgRating={artisan.avgRating} ratingCount={artisan.ratingCount} />
                {artisan.verificationStatus === "verified" && (
                  <span>· Verified maker</span>
                )}
              </div>
            </div>
            <span className="shrink-0 text-sm font-medium text-accent whitespace-nowrap">
              View portfolio →
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
