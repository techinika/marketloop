"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { formatPrice, mediaUrl } from "@/lib/publicApi";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";

export function HeroGallery({ products }: { products: Product[] }) {
  const slides = useMemo(() => products.filter((p) => p.images.length > 0).slice(0, 3), [products]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), 4800);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-surface-muted" />
    );
  }

  return (
    <div className="w-full">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-surface-muted">
        {slides.map((slide, i) => (
          <Link
            key={slide.id}
            href={`/product/${slide.id}`}
            className={cn(
              "absolute inset-0 block transition-opacity duration-500",
              i === index ? "opacity-100" : "pointer-events-none opacity-0",
            )}
          >
            <Image
              src={mediaUrl(slide.images[0])}
              alt={slide.title}
              fill
              priority={i === 0}
              sizes="(max-width: 1024px) 100vw, 48vw"
              className="object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-6 pb-5 pt-16">
              <span className="block text-xs font-medium text-white/80">
                {slide.category}
                {slide.region ? ` · ${slide.region}` : ""}
              </span>
              <span className="heading mt-1 block text-xl text-white">
                {slide.title}
              </span>
              <span className="tabular-nums-price mt-0.5 block text-sm font-medium text-white/90">
                {formatPrice(slide.priceAmount, slide.priceCurrency)}
              </span>
            </span>
          </Link>
        ))}
      </div>

      {slides.length > 1 && (
        <div className="mt-3 flex items-center justify-between gap-4">
          <p className="text-xs text-muted">
            Featured piece {index + 1} of {slides.length}
          </p>
          <div className="flex gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show ${slide.title}`}
                onClick={() => setIndex(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === index ? "w-6 bg-accent" : "w-2 bg-border hover:bg-muted",
                )}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}