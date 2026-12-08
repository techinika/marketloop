"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/ExploreFeed";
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

  const visible = useMemo(() => {
    if (selected === "All") return products.slice(0, 6);
    return products.filter((p) => p.category === selected).slice(0, 6);
  }, [products, selected]);

  return (
    <section id="collection" className="container-page py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="heading text-3xl text-foreground sm:text-4xl">
            Handcrafted collection
          </h2>
          <p className="mt-2 max-w-xl text-base text-secondary">
            Browse woven baskets, geometric panels, wood carvings, and jewelry — made by hand.
          </p>
        </div>
        <Link href="/explore" className="btn btn-secondary">
          Explore all
        </Link>
      </div>

      {/* Interactive category filter bar */}
      <div className="mt-8 flex items-center gap-1.5 overflow-x-auto pb-1">
        {HOME_TABS.map((tab) => {
          const active = selected === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setSelected(tab)}
              className={cn(
                "min-h-[44px] shrink-0 rounded-lg px-4 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "bg-foreground text-surface"
                  : "bg-surface-muted/70 text-secondary hover:bg-surface-muted hover:text-foreground",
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
            {products.length === 0
              ? "No handcrafts listed yet. Be the first artisan to share your work."
              : `No pieces in ${selected} right now.`}
          </p>
          {products.length === 0 ? (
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
