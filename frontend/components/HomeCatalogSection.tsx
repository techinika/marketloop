"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/ExploreFeed";
import { getLocalListings } from "@/lib/localMarket";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";

const HOME_TABS = [
  "All",
  "Agaseke Baskets",
  "Imigongo Art",
  "Wood Carving",
  "Jewelry & Beadwork",
  "Textiles & Batik",
  "Pottery",
];

export function HomeCatalogSection({ products }: { products: Product[] }) {
  const [selected, setSelected] = useState("All");
  const [localItems, setLocalItems] = useState<Product[]>([]);

  useEffect(() => {
    const activeLocal = getLocalListings().filter((p) => p.status !== "removed");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- merge locally created studio crafts immediately
    setLocalItems(activeLocal);
  }, []);

  const mergedProducts = useMemo(() => {
    const seen = new Set(products.map((p) => p.id));
    return [...localItems.filter((p) => !seen.has(p.id)), ...products];
  }, [localItems, products]);

  const visible = useMemo(() => {
    if (selected === "All") return mergedProducts.slice(0, 6);
    return mergedProducts.filter((p) => p.category === selected).slice(0, 6);
  }, [mergedProducts, selected]);

  return (
    <section id="collection" className="container-page py-16 sm:py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Curated showcase</p>
          <h2 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
            Handcrafted collection
          </h2>
          <p className="mt-2 max-w-xl text-base text-secondary">
            Woven baskets, geometric panels, wood carvings, and jewelry — crafted by named African studios.
          </p>
        </div>
        <Link href="/explore" className="btn btn-secondary">
          Explore all crafts
        </Link>
      </div>

      {/* Category filter strip */}
      <div className="mt-8 flex items-center gap-2 overflow-x-auto border-b border-border pb-3">
        {HOME_TABS.map((tab) => {
          const active = selected === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setSelected(tab)}
              className={cn(
                "min-h-[40px] shrink-0 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-foreground text-surface"
                  : "text-secondary hover:bg-surface-muted hover:text-foreground",
              )}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-border bg-surface p-10 text-center">
          <p className="text-sm text-secondary">
            {mergedProducts.length === 0
              ? "No handcrafts listed yet. Be the first artisan to share your work."
              : `No pieces in ${selected} right now.`}
          </p>
          {mergedProducts.length === 0 ? (
            <Link href="/sell/new" className="btn btn-primary mt-4">
              List a craft
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setSelected("All")}
              className="btn btn-secondary mt-4"
            >
              Show all crafts
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
