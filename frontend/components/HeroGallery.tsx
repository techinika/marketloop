"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { SafeImage } from "@/components/ui/SafeImage";
import { formatPrice, mediaUrl } from "@/lib/publicApi";
import type { Product } from "@/types";
import { cn } from "@/lib/cn";

export function HeroGallery({ products }: { products: Product[] }) {
  const slides = useMemo(
    () => products.filter((p) => Array.isArray(p.images) && p.images.length > 0).slice(0, 4),
    [products],
  );
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setIndex((i) => (i + 1) % slides.length);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-surface-muted">
        <SafeImage
          src="/igiseke.jpeg"
          alt="Handwoven African craft artistry"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 48vw"
          className="object-cover"
          fallbackLabel="Handi Studio"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-6 pb-5 pt-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/75">
            Handi Curated Gallery
          </p>
          <p className="heading mt-1 text-2xl text-white">Authentic African craftsmanship</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-surface-muted">
        {slides.map((slide, i) => {
          const src = mediaUrl(slide.images[0]);
          const maker = slide.artisanStoreName?.trim() || slide.artisanName?.trim();
          return (
            <Link
              key={slide.id}
              href={`/product/${slide.id}`}
              aria-hidden={i !== index}
              tabIndex={i === index ? 0 : -1}
              className={cn(
                "absolute inset-0 block transition-opacity duration-500",
                i === index ? "opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <SafeImage
                src={src}
                alt={slide.title}
                fill
                priority={i === 0}
                sizes="(max-width: 1024px) 100vw, 48vw"
                className="object-cover"
                fallbackLabel={slide.category}
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-6 pb-5 pt-20">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-white/75">
                  {slide.category}
                  {slide.region ? ` · ${slide.region}` : ""}
                  {maker ? ` · By ${maker}` : ""}
                </span>
                <span className="heading mt-1.5 block text-xl text-white sm:text-2xl">
                  {slide.title}
                </span>
                <span className="tabular-nums-price mt-1 block text-sm font-semibold text-white/95">
                  {formatPrice(slide.priceAmount, slide.priceCurrency)}
                </span>
              </span>
            </Link>
          );
        })}
      </div>

      {slides.length > 1 && (
        <div className="mt-3 flex items-center justify-between gap-4">
          <p className="text-xs text-muted tabular-nums-price">
            Featured {index + 1} / {slides.length}
          </p>
          <div className="flex items-center">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                aria-label={`Show ${slide.title}`}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
                className="flex min-h-[40px] min-w-[28px] items-center justify-center px-1"
              >
                <span
                  className={cn(
                    "block h-1.5 rounded-full transition-all",
                    i === index ? "w-6 bg-accent" : "w-2 bg-border hover:bg-muted",
                  )}
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}