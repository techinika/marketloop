"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { formatPrice, isInlineMedia, mediaUrl } from "@/lib/publicApi";
import { deleteLocalListing } from "@/lib/localMarket";
import { fetchMyListings, updateProduct } from "@/lib/products";
import type { Product } from "@/types";
import { EditProductModal } from "@/components/EditProductModal";
import { useToast } from "@/components/ui/Toast";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListRowSkeleton } from "@/components/ui/Skeleton";

function ReadyToShipStock({
  product,
  onUpdated,
}: {
  product: Product;
  onUpdated: (next: Product) => void;
}) {
  const { toast } = useToast();
  const [stock, setStock] = useState(String(product.quantityAvailable ?? 0));
  const [saving, setSaving] = useState(false);

  const parsed = Number(stock);
  const valid = Number.isInteger(parsed) && parsed >= 0;
  const dirty = valid && parsed !== (product.quantityAvailable ?? 0);

  const save = async () => {
    if (!valid) {
      toast({ title: "Enter a whole number", description: "Stock must be 0 or more.", variant: "error" });
      return;
    }
    setSaving(true);
    try {
      const next = await updateProduct(product.id, { quantityAvailable: parsed });
      onUpdated(next);
      setStock(String(next.quantityAvailable ?? parsed));
      toast({
        title: "Stock updated",
        description: parsed === 0 ? "This piece now shows as sold out." : `${parsed} in stock.`,
      });
    } catch (err) {
      toast({ title: "Couldn't update stock", description: err instanceof Error ? err.message : "Try again.", variant: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-xs text-muted">
        In stock
        <input
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={stock}
          onChange={(e) => setStock(e.target.value)}
          className="field h-9 w-20 py-1 text-sm"
        />
      </label>
      <button type="button" onClick={save} disabled={saving || !dirty} className="btn btn-secondary h-9 px-3 text-xs">
        {saving ? "Saving..." : "Update"}
      </button>
    </div>
  );
}

function MadeToOrderControls({
  product,
  onUpdated,
}: {
  product: Product;
  onUpdated: (next: Product) => void;
}) {
  const { toast } = useToast();
  const [toggling, setToggling] = useState(false);
  const accepting = product.acceptingOrders !== false;

  const toggleAccepting = async () => {
    setToggling(true);
    try {
      const next = await updateProduct(product.id, { acceptingOrders: !accepting });
      onUpdated(next);
      toast({ title: accepting ? "Orders paused" : "Accepting orders" });
    } catch (err) {
      toast({ title: "Couldn't update status", description: err instanceof Error ? err.message : "Try again.", variant: "error" });
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs text-muted">
        {accepting ? "Open for custom orders" : "Orders paused"}
      </span>
      <button type="button" onClick={toggleAccepting} disabled={toggling} className="btn btn-secondary h-9 px-3 text-xs">
        {toggling ? "Saving..." : accepting ? "Pause orders" : "Resume orders"}
      </button>
    </div>
  );
}

export function MyListings() {
  const { toast } = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setError(null);
      try {
        const rows = await fetchMyListings();
        if (!cancelled) setProducts(rows.filter((p) => p.status !== "removed"));
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load your listings");
        setProducts([]);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const replaceProduct = (next: Product) => {
    setProducts((prev) => (prev ? prev.map((p) => (p.id === next.id ? next : p)) : prev));
  };

  const handleRemove = async (product: Product) => {
    try {
      if (product.id.startsWith("local-")) {
        deleteLocalListing(product.id);
      } else {
        await updateProduct(product.id, { status: "removed" });
      }
      setProducts((prev) => (prev ? prev.filter((p) => p.id !== product.id) : prev));
      toast({ title: "Listing removed", description: product.title, variant: "info" });
    } catch (err) {
      toast({
        title: "Could not remove listing",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="heading text-2xl text-foreground sm:text-3xl">
            My studio listings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Add new handcrafts, adjust stock, or pause commissions anytime.
          </p>
        </div>
        <Link href="/sell/new" className="btn btn-primary shrink-0">
          + Add craft
        </Link>
      </div>

      {products === null ? (
        <div className="mt-8 flex flex-col gap-4">
          <ListRowSkeleton />
          <ListRowSkeleton />
        </div>
      ) : products.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon="package"
            title="No crafts listed yet"
            description="Share your first handmade basket, carving, painting, or textile in under a minute."
          >
            <Link href="/sell/new" className="btn btn-primary">
              Sell a craft
            </Link>
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {products.map((product) => {
            const isSoldOut = product.productType === "ready_to_ship" && product.quantityAvailable === 0;
            const kindLabel =
              product.productType === "made_to_order"
                ? `Made to order · ~${product.productionTimeDays || 7} days`
                : isSoldOut
                  ? "Ready to ship · Sold out"
                  : `Ready to ship · ${product.quantityAvailable ?? 1} in stock`;

            return (
              <li key={product.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-4">
                  <Link href={`/product/${product.id}`} className="shrink-0">
                    {product.images[0] ? (
                      <Image
                        src={mediaUrl(product.images[0])}
                        alt={product.title}
                        width={96}
                        height={80}
                        unoptimized={isInlineMedia(mediaUrl(product.images[0]))}
                        className="h-20 w-24 rounded-xl border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-24 items-center justify-center rounded-xl bg-surface-muted text-xs text-muted">
                        No photo
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      {product.category}
                      {product.region ? ` · ${product.region}` : ""}
                      {` · ${kindLabel}`}
                    </p>
                    <Link
                      href={`/product/${product.id}`}
                      className="mt-0.5 block truncate text-base font-medium text-foreground hover:underline"
                    >
                      {product.title}
                    </Link>
                    <p className="tabular-nums-price mt-1 text-sm font-semibold text-foreground">
                      {formatPrice(product.priceAmount, product.priceCurrency)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {product.isBiddingEnabled && product.status === "active" && (
                      <Link
                        href={`/sell/my-listings/${product.id}/bids`}
                        className="btn btn-secondary h-9 px-3 text-xs"
                      >
                        Offers
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditing(product)}
                      className="btn btn-secondary h-9 px-3 text-xs"
                    >
                      Edit
                    </button>
                    <Link
                      href={`/product/${product.id}`}
                      className="btn btn-secondary h-9 px-3 text-xs"
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(product)}
                      className="btn btn-danger-ghost h-9 px-3 text-xs"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {(product.productType === "ready_to_ship" || product.productType === "made_to_order") && (
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3.5">
                    {product.productType === "ready_to_ship" ? (
                      <ReadyToShipStock product={product} onUpdated={replaceProduct} />
                    ) : (
                      <MadeToOrderControls product={product} onUpdated={replaceProduct} />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      <EditProductModal
        product={editing}
        onClose={() => setEditing(null)}
        onSaved={replaceProduct}
      />
    </div>
  );
}
