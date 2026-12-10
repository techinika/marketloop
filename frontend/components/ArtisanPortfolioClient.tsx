"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/ExploreFeed";
import { useSession } from "@/components/SessionContext";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import type { Product } from "@/types";

export function SharePortfolioButton({ uid, studioName }: { uid: string; studioName: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/artisan/${uid}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({
        title: "Portfolio link copied",
        description: `Share ${studioName}'s portfolio anywhere.`,
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: "Share link ready",
        description: url,
        variant: "info",
      });
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className="btn btn-secondary min-h-[40px] px-4 text-xs"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4"
        aria-hidden="true"
      >
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4" />
        <path d="m15.4 6.5-6.8 4" />
      </svg>
      <span>{copied ? "Link copied" : "Share portfolio"}</span>
    </button>
  );
}

export function ArtisanPortfolioBrowser({
  uid,
  products,
  artisanName,
}: {
  uid: string;
  products: Product[];
  artisanName: string;
}) {
  const { user } = useSession();
  const [availability, setAvailability] = useState<"all" | "ready_to_ship" | "made_to_order">("all");
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");

  const isOwner = uid === "local-studio" || (user !== null && user.uid === uid);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    return unique;
  }, [products]);

  const counts = useMemo(() => {
    const rts = products.filter((p) => p.productType === "ready_to_ship").length;
    const mto = products.filter((p) => p.productType !== "ready_to_ship").length;
    return { all: products.length, rts, mto };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (availability === "ready_to_ship" && p.productType !== "ready_to_ship") return false;
      if (availability === "made_to_order" && p.productType === "ready_to_ship") return false;
      if (category !== "all" && p.category !== category) return false;
      if (q) {
        const hitTitle = p.title.toLowerCase().includes(q);
        const hitCat = p.category.toLowerCase().includes(q);
        const hitSku = (p.sku ?? "").toLowerCase().includes(q);
        const hitMat = (p.materials ?? []).some((m) => m.toLowerCase().includes(q));
        if (!hitTitle && !hitCat && !hitSku && !hitMat) return false;
      }
      return true;
    });
  }, [products, availability, category, search]);

  if (products.length === 0) {
    return (
      <div className="mt-8">
        <EmptyState
          icon="package"
          title="Portfolio works coming soon"
          description={`${artisanName} hasn't published any active works yet. Check back soon or explore other studios.`}
        >
          {isOwner ? (
            <Link href="/sell/new" className="btn btn-primary">
              Add your first piece
            </Link>
          ) : (
            <Link href="/explore" className="btn btn-secondary">
              Discover other crafts
            </Link>
          )}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-6">
      {/* Portfolio filter toolbar */}
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/60 p-1">
            {(
              [
                { id: "all", label: `All works (${counts.all})` },
                { id: "ready_to_ship", label: `Ready to ship (${counts.rts})` },
                { id: "made_to_order", label: `Made to order (${counts.mto})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAvailability(tab.id)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                  availability === tab.id
                    ? "bg-surface text-foreground shadow-soft"
                    : "text-secondary hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {categories.length > 1 && (
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter portfolio by category"
              className="field h-9 py-1 text-xs"
            >
              <option value="all">All disciplines</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title, material, or SKU..."
            aria-label="Search artisan portfolio"
            className="field h-9 w-full sm:w-64"
          />
          {isOwner && (
            <Link href="/dashboard?tab=products" className="btn btn-secondary min-h-[36px] px-3.5 text-xs">
              Manage in Studio
            </Link>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-sm text-secondary">No portfolio works match that filter.</p>
          <button
            type="button"
            onClick={() => {
              setAvailability("all");
              setCategory("all");
              setSearch("");
            }}
            className="btn btn-secondary mt-4"
          >
            Show all {products.length} works
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
