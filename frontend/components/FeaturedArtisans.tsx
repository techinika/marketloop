import Link from "next/link";

import { RatingBadge } from "@/components/ui/Rating";
import { SafeImage } from "@/components/ui/SafeImage";
import { stripHtml } from "@/lib/html";
import { mediaUrl } from "@/lib/publicApi";
import type { ArtisanStorefront } from "@/types";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function ArtisanCard({ artisan }: { artisan: ArtisanStorefront }) {
  const shopName = artisan.storeName?.trim() || artisan.name;
  const resolvedPhoto = artisan.photoUrl ? mediaUrl(artisan.photoUrl) : null;
  const bioPreview = artisan.storeBio ? stripHtml(artisan.storeBio) : "";

  return (
    <Link
      href={`/artisan/${artisan.uid}`}
      className="card-interactive group flex flex-col gap-4 p-6"
    >
      <div className="flex items-center gap-3.5">
        {resolvedPhoto ? (
          <div className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border bg-surface-muted">
            <SafeImage
              src={resolvedPhoto}
              alt={shopName}
              fill
              sizes="48px"
              className="object-cover"
            />
          </div>
        ) : (
          <span
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-sm font-semibold text-foreground"
          >
            {initials(shopName)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-base font-semibold text-foreground group-hover:underline">
            <span className="truncate">{shopName}</span>
            {artisan.isVerifiedSeller && (
              <span
                className="shrink-0 text-accent"
                title="Verified artisan"
                aria-label="Verified artisan"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="size-4" aria-hidden="true">
                  <path d="M12 2 4 5v6c0 5 3.4 8.5 8 11 4.6-2.5 8-6 8-11V5l-8-3Zm-1 13-3-3 1.4-1.4L11 12.2l4.6-4.6L17 9l-6 6Z" />
                </svg>
              </span>
            )}
          </p>
          <p className="truncate text-xs text-muted">
            {artisan.storeRegion || "Artisan Studio"}
            {artisan.name && artisan.name !== shopName ? ` · ${artisan.name}` : ""}
          </p>
        </div>
      </div>

      {bioPreview ? (
        <p className="line-clamp-2 text-sm leading-6 text-secondary">{bioPreview}</p>
      ) : (
        <p className="text-sm italic text-muted">
          View handmade works and studio portfolio.
        </p>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3.5 text-xs text-muted">
        <span className="truncate">
          {artisan.specialties.slice(0, 2).join(" · ") || "Craft Portfolio"}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <RatingBadge avgRating={artisan.avgRating} ratingCount={artisan.ratingCount} />
          <span className="font-medium text-accent group-hover:translate-x-0.5 transition-transform">
            Portfolio →
          </span>
        </div>
      </div>
    </Link>
  );
}

export function FeaturedArtisans({ artisans }: { artisans: ArtisanStorefront[] }) {
  if (artisans.length === 0) return null;
  return (
    <section id="artisans" className="border-t border-border bg-surface py-16 sm:py-20">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Named makers</p>
            <h2 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
              Meet the artisans
            </h2>
            <p className="mt-2 max-w-xl text-base text-secondary">
              Explore each maker&apos;s public craft portfolio and commission directly from their studio.
            </p>
          </div>
          <Link href="/artisan" className="btn btn-secondary">
            View all studios
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {artisans.map((artisan) => (
            <ArtisanCard key={artisan.uid} artisan={artisan} />
          ))}
        </div>
      </div>
    </section>
  );
}
