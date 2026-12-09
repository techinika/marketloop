"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/ExploreFeed";
import { EmptyState } from "@/components/ui/EmptyState";
import { RichText } from "@/components/ui/RichText";
import {
  getLocalListings,
  getLocalStorefrontProfile,
  type LocalStorefrontProfile,
} from "@/lib/localMarket";
import { mediaUrl } from "@/lib/publicApi";
import type { Product } from "@/types";

export function LocalStorefrontBanner({ uid }: { uid: string }) {
  const [profile, setProfile] = useState<LocalStorefrontProfile | null>(null);

  useEffect(() => {
    if (uid !== "local-studio") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync client storefront profile
    setProfile(getLocalStorefrontProfile());
  }, [uid]);

  if (!profile) return null;

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center gap-3">
        {profile.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={mediaUrl(profile.logoUrl)}
            alt={profile.storeName || "Studio logo"}
            className="size-10 shrink-0 rounded-xl border border-border object-cover"
          />
        )}
        {(profile.storeName || profile.storeRegion || profile.artisanName) && (
          <p className="text-xs font-medium text-accent-strong">
            {profile.storeName || "Your Craft Studio"}
            {profile.artisanName && profile.artisanName !== profile.storeName
              ? ` · ${profile.artisanName}`
              : ""}
            {profile.storeRegion ? ` · ${profile.storeRegion}` : ""}
          </p>
        )}
      </div>
      {profile.storeBio && (
        <RichText
          html={profile.storeBio}
          className="max-w-2xl text-base leading-7 text-secondary"
        />
      )}
      {profile.specialties && profile.specialties.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {profile.specialties.map((specialty) => (
            <Link
              key={specialty}
              href={`/explore?category=${encodeURIComponent(specialty)}`}
              className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              {specialty}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function LocalStorefrontListings({
  uid,
  initialProducts,
  artisanName,
}: {
  uid: string;
  initialProducts: Product[];
  artisanName: string;
}) {
  const [localProducts, setLocalProducts] = useState<Product[]>([]);

  useEffect(() => {
    const all = getLocalListings().filter(
      (p) => p.status !== "removed" && (uid === "local-studio" || p.artisanId === uid),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate client-created listings
    setLocalProducts(all);
  }, [uid]);

  const seen = new Set(initialProducts.map((p) => p.id));
  const merged = [...localProducts.filter((p) => !seen.has(p.id)), ...initialProducts];

  if (merged.length === 0) {
    return (
      <div className="mt-8">
        <EmptyState
          icon="package"
          title="No pieces on display yet"
          description={`${artisanName} hasn't published an active listing yet — check back soon.`}
        >
          <Link href="/explore" className="btn btn-secondary">
            Discover other artisans
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {merged.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
