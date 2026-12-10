"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { fetchFeed } from "@/lib/products";
import {
  DEFAULT_FILTERS,
  filtersEqual,
  filtersFromParams,
  paramsFromFilters,
  SORTS,
  toNumber,
  type ExploreFilters,
} from "@/lib/exploreFilters";
import {
  CATEGORIES,
  type FeedSortBy,
  type Product,
  type ProductFeed,
  type ProductType,
} from "@/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { SafeImage } from "@/components/ui/SafeImage";
import { ProductCardSkeleton } from "@/components/ui/Skeleton";
import { useCart } from "@/components/CartContext";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";

const QUICK_CATEGORIES = [
  "",
  "Agaseke Baskets",
  "Imigongo Art",
  "Wood Carving",
  "Jewelry & Beadwork",
  "Textiles & Batik",
  "Pottery",
];

export function ExploreFeed({
  initialData = null,
  initialFilters = null,
}: {
  initialData?: ProductFeed | null;
  initialFilters?: ExploreFilters | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<ExploreFilters>(() =>
    filtersFromParams(searchParams),
  );
  const hasPaintedInitial = useRef<boolean>(Boolean(initialData));

  const [products, setProducts] = useState<Product[]>(initialData?.products ?? []);
  const [page, setPage] = useState(initialData?.page ?? 1);
  const [hasMore, setHasMore] = useState(initialData?.hasMore ?? false);
  const [loading, setLoading] = useState(!initialData);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState(filters.search);
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => {
        const next = { ...prev, search: searchInput.trim() };
        return filtersEqual(prev, next) ? prev : next;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const set = <K extends keyof ExploreFilters>(key: K, value: ExploreFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    const params = paramsFromFilters(filters);
    const qs = params.toString();
    router.replace(qs ? `/explore?${qs}` : "/explore", { scroll: false });
  }, [filters, router]);

  useEffect(() => {
    let cancelled = false;
    const silentRefresh =
      hasPaintedInitial.current &&
      initialFilters !== null &&
      filtersEqual(filters, initialFilters);
    hasPaintedInitial.current = false;

    const run = async () => {
      if (!silentRefresh) {
        setLoading(true);
      }
      setError(null);
      try {
        // Always call fetchFeed so client-saved listings and fresh uncached
        // backend listings appear immediately on Discover.
        const feed = await fetchFeed({
          search: filters.search || undefined,
          category: filters.category || undefined,
          currency: filters.currency || undefined,
          isBiddingEnabled: filters.biddingOnly ? true : undefined,
          priceMin: toNumber(filters.priceMin),
          priceMax: toNumber(filters.priceMax),
          sortBy: filters.sortBy,
          productType: filters.productType || undefined,
          page: 1,
        });
        if (cancelled) return;
        setProducts(feed.products);
        setPage(feed.page);
        setHasMore(feed.hasMore);
      } catch (err) {
        if (cancelled) return;
        if (!silentRefresh) {
          setError(err instanceof Error ? err.message : "Failed to load pieces");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [filters, initialFilters]);

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const nextPage = page + 1;
      const feed = await fetchFeed({
        search: filters.search || undefined,
        category: filters.category || undefined,
        currency: filters.currency || undefined,
        isBiddingEnabled: filters.biddingOnly ? true : undefined,
        priceMin: toNumber(filters.priceMin),
        priceMax: toNumber(filters.priceMax),
        sortBy: filters.sortBy,
        productType: filters.productType || undefined,
        page: nextPage,
      });
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...feed.products.filter((p) => !seen.has(p.id))];
      });
      setPage(feed.page);
      setHasMore(feed.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load more pieces");
    } finally {
      setLoadingMore(false);
    }
  };

  const clearAll = () => {
    setSearchInput("");
    setFilters(DEFAULT_FILTERS);
  };

  const activeCount =
    (filters.search !== "" ? 1 : 0) +
    (filters.category !== "" ? 1 : 0) +
    (filters.productType !== "" ? 1 : 0);

  return (
    <div className="container-page py-8 pb-24 sm:py-12 lg:pb-16">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Marketplace gallery</p>
          <h1 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
            Discover handcrafts
          </h1>
          <p className="mt-1.5 text-sm text-secondary">
            Original works ready to ship or crafted to order, each permanently credited to its maker.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search crafts, studios, or SKU..."
            aria-label="Search pieces by name, studio, or SKU"
            className="field h-10 w-full pl-10"
          />
        </div>
      </div>

      {/* Category filter strip */}
      <div className="mt-7 flex items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_CATEGORIES.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat || "all"}
              type="button"
              onClick={() => set("category", cat)}
              className={cn(
                "min-h-[40px] shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-foreground text-surface"
                  : "bg-surface-muted/70 text-secondary hover:bg-surface-muted hover:text-foreground",
              )}
            >
              {cat || "All crafts"}
            </button>
          );
        })}
        {CATEGORIES.filter((c) => !QUICK_CATEGORIES.includes(c)).map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => set("category", cat)}
              className={cn(
                "min-h-[40px] shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-foreground text-surface"
                  : "bg-surface-muted/70 text-secondary hover:bg-surface-muted hover:text-foreground",
              )}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Availability + Sort bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="inline-flex rounded-lg border border-border bg-surface-muted/60 p-1">
          {(
            [
              { value: "", label: "All" },
              { value: "ready_to_ship", label: "Ready to ship" },
              { value: "made_to_order", label: "Made to order" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value || "all-types"}
              type="button"
              onClick={() => set("productType", opt.value as ProductType | "")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                filters.productType === opt.value
                  ? "bg-surface text-foreground shadow-soft"
                  : "text-secondary hover:text-foreground",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          {!loading && products.length > 0 && (
            <span className="hidden text-xs text-muted tabular-nums-price sm:inline">
              {products.length} {products.length === 1 ? "piece" : "pieces"}
            </span>
          )}
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
          <select
            value={filters.sortBy}
            onChange={(e) => set("sortBy", e.target.value as FeedSortBy)}
            aria-label="Sort pieces"
            className="field h-9 py-1 text-sm"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && !loading && (
        <p className="card mt-6 bg-danger-soft p-4 text-sm text-danger">{error}</p>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon="search"
            title={activeCount > 0 ? "No crafts match those filters" : "No pieces yet"}
            description={
              activeCount > 0
                ? "Try clearing a filter or searching by another craft name or SKU."
                : "Be the first artisan to share a handmade piece — it takes under a minute."
            }
          >
            {activeCount > 0 ? (
              <button
                type="button"
                onClick={clearAll}
                className="btn btn-secondary"
              >
                Reset filters
              </button>
            ) : (
              <Link href="/sell/new" className="btn btn-primary">
                Sell a craft
              </Link>
            )}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          {hasMore && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="btn btn-secondary px-7"
              >
                {loadingMore ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const cover = product.images[0];
  const { addItem, openCart } = useCart();
  const { toast } = useToast();
  const avail = availabilityMeta(product);
  const creatorName =
    product.artisanStoreName?.trim() ||
    product.artisanName?.trim() ||
    null;

  const canQuickAdd =
    product.status === "active" &&
    !product.isBiddingEnabled &&
    !(product.productType === "ready_to_ship" && (product.quantityAvailable ?? 0) <= 0);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addItem(product, 1);
    toast({
      title: "Added to bag",
      description: product.title,
    });
    openCart();
  };

  return (
    <article className="card-interactive group flex flex-col overflow-hidden">
      <Link
        href={`/product/${product.id}`}
        className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted"
      >
        <SafeImage
          src={cover ? mediaUrl(cover) : null}
          alt={product.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          fallbackLabel={product.category}
        />
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          <span className="truncate">
            {product.category}
            {product.region ? ` · ${product.region}` : ""}
          </span>
          {product.sku && (
            <span className="font-mono text-[10px] tracking-normal text-muted/85 shrink-0">
              {product.sku}
            </span>
          )}
        </div>

        <Link
          href={`/product/${product.id}`}
          className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug text-foreground hover:underline"
        >
          {product.title}
        </Link>

        {creatorName && (
          <p className="mt-1 truncate text-xs text-secondary">
            By{" "}
            <Link
              href={`/artisan/${product.artisanId}`}
              className="font-medium text-foreground/90 underline-offset-2 hover:text-accent hover:underline"
            >
              {creatorName}
            </Link>
          </p>
        )}

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-border/70 pt-4">
          <div className="min-w-0">
            <p className="tabular-nums-price text-base font-semibold text-foreground">
              {formatPrice(product.priceAmount, product.priceCurrency)}
            </p>
            {avail && (
              <p className="mt-0.5 truncate text-xs text-muted">{avail.label}</p>
            )}
          </div>

          {canQuickAdd ? (
            <button
              type="button"
              onClick={handleQuickAdd}
              className="btn btn-secondary min-h-[40px] px-3.5 text-xs"
            >
              Add to bag
            </button>
          ) : (
            <Link
              href={`/product/${product.id}`}
              className="btn btn-secondary min-h-[40px] px-3.5 text-xs"
            >
              View
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/** Availability text for feed cards and detail pages. */
export function availabilityMeta(product: Product): { label: string; cls: string } | null {
  if (product.status !== "active") return null;
  if (product.isBiddingEnabled) return { label: "Accepting offers", cls: "badge-info" };
  if (product.productType === "made_to_order") {
    const cap = product.maxConcurrentOrders ?? null;
    const fullyBooked =
      product.acceptingOrders === false ||
      (cap !== null && (product.currentOpenOrders ?? 0) >= cap);
    if (fullyBooked) return { label: "Fully booked", cls: "badge-neutral" };
    return {
      label: product.productionTimeDays > 0
        ? `Made in ~${product.productionTimeDays}d`
        : "Made to order",
      cls: "badge-ochre",
    };
  }
  if (product.productType === "ready_to_ship") {
    return (product.quantityAvailable ?? 0) > 0
      ? { label: "Ready to ship", cls: "badge-secondary" }
      : { label: "Sold out", cls: "badge-neutral" };
  }
  return null;
}
