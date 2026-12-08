"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { ProductCard } from "@/components/ExploreFeed";
import { EmptyState } from "@/components/ui/EmptyState";
import { getLocalListings } from "@/lib/localMarket";
import type { Product } from "@/types";

const STORE_PROFILE_KEY = "handi_storefront_profile_v1";

interface LocalProfile {
  storeName?: string;
  storeRegion?: string;
  storeBio?: string;
  specialties?: string[];
}

export function LocalStorefrontBanner({ uid }: { uid: string }) {
  const [profile, setProfile] = useState<LocalProfile | null>(null);

  useEffect(() => {
    if (uid !== "local-studio") return;
    try {
      const raw = window.localStorage.getItem(STORE_PROFILE_KEY);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- sync client storefront profile
        setProfile(JSON.parse(raw) as LocalProfile);
      }
    } catch {
      // Ignore storage error
    }
  }, [uid]);

  if (!profile) return null;

  return (
    <div className="mt-3 space-y-2">
      {(profile.storeName || profile.storeRegion) && (
        <p className="text-xs font-medium text-accent-strong">
          {profile.storeName || "Your Craft Studio"}
          {profile.storeRegion ? ` · ${profile.storeRegion}` : ""}
        </p>
      )}
      {profile.storeBio && (
        <p className="max-w-2xl text-base leading-7 text-secondary">
          {profile.storeBio}
        </p>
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
