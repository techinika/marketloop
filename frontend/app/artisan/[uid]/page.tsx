import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { LocalStorefrontBanner, LocalStorefrontListings } from "@/components/LocalStorefrontClient";
import { RatingBadge } from "@/components/ui/Rating";
import { RichText } from "@/components/ui/RichText";
import { HandiDivider } from "@/components/HandiPattern";
import { stripHtml } from "@/lib/html";
import { fetchArtisanProfile } from "@/lib/products";
import { isInlineMedia, mediaUrl } from "@/lib/publicApi";
import { absoluteUrl } from "@/lib/seo";
import type { ArtisanProfile } from "@/types";

export const revalidate = 120;

function shopNameOf(profile: ArtisanProfile): string {
  const { artisan } = profile;
  return artisan.storeName?.trim() || artisan.name?.trim() || "Artisan Studio";
}

function initials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "A";
  return cleaned
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

const loadStorefront = cache(async (uid: string): Promise<ArtisanProfile | null> => {
  if (uid === "local-studio") {
    return {
      artisan: {
        uid: "local-studio",
        name: "Your Craft Studio",
        photoUrl: null,
        storeName: "Your Craft Studio",
        storeBio: "",
        storeRegion: null,
        specialties: [],
        avgRating: null,
        ratingCount: 0,
        isVerifiedSeller: true,
        joinedAt: new Date("2026-01-01T00:00:00.000Z").toISOString(),
      },
      products: [],
      page: 1,
      pageSize: 0,
      hasMore: false,
    };
  }
  try {
    return await fetchArtisanProfile(uid);
  } catch {
    return null;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ uid: string }>;
}): Promise<Metadata> {
  try {
    const { uid } = await params;
    const profile = await loadStorefront(uid);
    if (!profile) {
      return { title: "Artisan Studio", robots: { index: false } };
    }
    const name = shopNameOf(profile);
    const rawBio = stripHtml(profile.artisan.storeBio ?? "");
    const description =
      rawBio.length >= 120
        ? rawBio.slice(0, 160)
        : `${rawBio}${rawBio ? " " : ""}Shop handmade African craft directly from ${name} on Handi with escrow protection.`.slice(
            0,
            160,
          );
    return {
      title: name,
      description,
      alternates: { canonical: `/artisan/${uid}` },
      openGraph: { title: name, description, url: `/artisan/${uid}`, type: "profile" },
    };
  } catch {
    return { title: "Artisan Studio", robots: { index: false } };
  }
}

export default async function ArtisanPage({
  params,
}: {
  params: Promise<{ uid: string }>;
}) {
  const { uid } = await params;
  const profile = await loadStorefront(uid);
  if (!profile) notFound();

  const { artisan } = profile;
  const products = Array.isArray(profile.products) ? profile.products : [];
  const specialties = Array.isArray(artisan.specialties) ? artisan.specialties : [];
  const name = shopNameOf(profile);
  const pageUrl = absoluteUrl(`/artisan/${uid}`);

  const resolvedPhoto = artisan.photoUrl ? mediaUrl(artisan.photoUrl) : null;

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: pageUrl,
    mainEntity: {
      "@type": "Person",
      name: artisan.name,
      url: pageUrl,
      ...(artisan.storeName ? { alternateName: artisan.storeName } : {}),
      ...(resolvedPhoto ? { image: resolvedPhoto } : {}),
      ...(artisan.storeRegion
        ? { homeLocation: { "@type": "Place", name: artisan.storeRegion } }
        : {}),
    },
  };

  return (
    <div className="flex-1">
      <JsonLd data={schema} />
      <section className="border-b border-border bg-surface">
        <div className="container-page py-10 sm:py-14">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Artisans", path: "/artisan" },
              { name: name, path: `/artisan/${uid}` },
            ]}
            className="mb-6"
          />
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            {resolvedPhoto ? (
              <Image
                src={resolvedPhoto}
                alt={name}
                width={96}
                height={96}
                unoptimized={isInlineMedia(resolvedPhoto)}
                className="size-24 shrink-0 rounded-full border border-border object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-24 shrink-0 items-center justify-center rounded-full bg-accent-soft text-2xl font-semibold text-accent-strong"
              >
                {initials(name)}
              </span>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="heading text-3xl text-foreground sm:text-4xl">{name}</h1>
                {artisan.isVerifiedSeller && (
                  <span className="badge badge-secondary" title="Verified seller">
                    Verified
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-secondary">
                {artisan.storeRegion && <span>{artisan.storeRegion}</span>}
                <RatingBadge avgRating={artisan.avgRating} ratingCount={artisan.ratingCount} />
                {artisan.photoUrl && artisan.name !== name && <span>{artisan.name}</span>}
              </div>

              <LocalStorefrontBanner uid={uid} />

              {uid !== "local-studio" && artisan.storeBio && (
                <RichText
                  html={artisan.storeBio}
                  className="mt-4 max-w-2xl text-base leading-7 text-secondary"
                />
              )}

              {uid !== "local-studio" && specialties.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {specialties.map((specialty) => (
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
          </div>
        </div>
      </section>

      <section className="container-page py-10 pb-24 sm:py-14 lg:pb-14">
        <div className="flex items-end justify-between gap-4">
          <h2 className="heading text-2xl text-foreground sm:text-3xl">
            Pieces by {name}
          </h2>
          {products.length > 0 && (
            <span className="text-sm text-muted">
              {products.length} {products.length === 1 ? "piece" : "pieces"}
            </span>
          )}
        </div>

        <HandiDivider className="mt-4 max-w-6xl" />

        <LocalStorefrontListings uid={uid} initialProducts={products} artisanName={name} />
      </section>
    </div>
  );
}
