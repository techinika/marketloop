"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { formatPrice, isInlineMedia, mediaUrl } from "@/lib/publicApi";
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
  const skippedInitialRef = useRef<string | null>(
    initialData && initialFilters ? JSON.stringify(initialFilters) : null,
  );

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
    const key = JSON.stringify(filters);
    if (skippedInitialRef.current === key && initialData) {
      return;
    }
    skippedInitialRef.current = null;

    const run = async () => {
      setLoading(true);
      setError(null);
      try {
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
        setError(err instanceof Error ? err.message : "Failed to load pieces");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [filters, initialData]);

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
      setProducts((prev) => [...prev, ...feed.products]);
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
    <div className="container-page py-8 pb-24 sm:py-12 lg:pb-14">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="heading text-3xl text-foreground sm:text-4xl">
            Discover handcrafts
          </h1>
          <p className="mt-1.5 text-sm text-secondary">
            Handmade pieces ready to ship or crafted to order by African artisans.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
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
            placeholder="Search baskets, carvings, art..."
            aria-label="Search pieces"
            className="field h-10 w-full pl-10"
          />
        </div>
      </div>

      {/* Category tabs */}
      <div className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_CATEGORIES.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat || "all"}
              type="button"
              onClick={() => set("category", cat)}
              className={cn(
                "min-h-[42px] shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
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
                "min-h-[42px] shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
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

      {/* Secondary availability + sort strip */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="inline-flex rounded-lg bg-surface-muted p-1">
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
          {activeCount > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-medium text-secondary hover:text-foreground"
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
                ? "Try clearing a filter or searching for another craft."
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
      <Link href={`/product/${product.id}`} className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
        {cover ? (
          <Image
            src={mediaUrl(cover)}
            alt={product.title}
            fill
            unoptimized={isInlineMedia(mediaUrl(cover))}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-muted">
            No photo
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs text-muted">
          {product.category}
          {product.region ? ` · ${product.region}` : ""}
        </p>

        <Link
          href={`/product/${product.id}`}
          className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug text-foreground hover:underline"
        >
          {product.title}
        </Link>

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <div>
            <p className="tabular-nums-price text-base font-semibold text-foreground">
              {formatPrice(product.priceAmount, product.priceCurrency)}
            </p>
            {avail && (
              <p className="mt-0.5 text-xs text-muted">{avail.label}</p>
            )}
          </div>

          {canQuickAdd ? (
            <button
              type="button"
              onClick={handleQuickAdd}
              className="btn btn-secondary min-h-[44px] px-3.5 text-xs"
            >
              Add to bag
            </button>
          ) : (
            <Link
              href={`/product/${product.id}`}
              className="btn btn-secondary min-h-[44px] px-3.5 text-xs"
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
