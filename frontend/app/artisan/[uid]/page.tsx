import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";

import { SharePortfolioButton } from "@/components/ArtisanPortfolioClient";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { LocalStorefrontBanner, LocalStorefrontListings } from "@/components/LocalStorefrontClient";
import { RatingBadge } from "@/components/ui/Rating";
import { RichText } from "@/components/ui/RichText";
import { SafeImage } from "@/components/ui/SafeImage";
import { stripHtml } from "@/lib/html";
import { fetchArtisanProfile } from "@/lib/products";
import { mediaUrl } from "@/lib/publicApi";
import { absoluteUrl } from "@/lib/seo";
import type { ArtisanProfile } from "@/types";

export const dynamic = "force-dynamic";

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

function formatJoinedYear(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "2026";
  return String(new Date(parsed).getFullYear());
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
    return await fetchArtisanProfile(uid, { pageSize: 48 });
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
      return { title: "Artisan Portfolio", robots: { index: false } };
    }
    const name = shopNameOf(profile);
    const rawBio = stripHtml(profile.artisan.storeBio ?? "");
    const description =
      rawBio.length >= 120
        ? rawBio.slice(0, 160)
        : `${rawBio}${rawBio ? " " : ""}Explore ${name}'s public craft portfolio and commission authentic African handcrafts on Handi.`.slice(
            0,
            160,
          );
    return {
      title: `${name} — Artisan Portfolio`,
      description,
      alternates: { canonical: `/artisan/${uid}` },
      openGraph: { title: `${name} — Artisan Portfolio`, description, url: `/artisan/${uid}`, type: "profile" },
    };
  } catch {
    return { title: "Artisan Portfolio", robots: { index: false } };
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

  const readyCount = products.filter((p) => p.productType === "ready_to_ship").length;
  const commissionCount = products.filter((p) => p.productType !== "ready_to_ship").length;
  const joinedYear = formatJoinedYear(artisan.joinedAt);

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

      {/* Public Studio Portfolio Monograph Masthead */}
      <section className="border-b border-border bg-surface">
        <div className="container-page py-10 sm:py-14">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Artisans", path: "/artisan" },
              { name: name, path: `/artisan/${uid}` },
            ]}
            className="mb-8"
          />

          <div className="grid gap-8 lg:grid-cols-[1.5fr_0.9fr] lg:items-start">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              {resolvedPhoto ? (
                <div className="relative size-24 shrink-0 overflow-hidden rounded-full border border-border bg-surface-muted sm:size-28">
                  <SafeImage
                    src={resolvedPhoto}
                    alt={name}
                    fill
                    sizes="112px"
                    className="object-cover"
                  />
                </div>
              ) : (
                <span
                  aria-hidden="true"
                  className="flex size-24 shrink-0 items-center justify-center rounded-full border border-border bg-accent-soft text-2xl font-semibold text-accent-strong sm:size-28"
                >
                  {initials(name)}
                </span>
              )}

              <div className="min-w-0 flex-1">
                <p className="eyebrow text-accent-strong">
                  Artisan Portfolio
                  {artisan.isVerifiedSeller ? " · Verified Maker" : ""}
                </p>

                <h1 className="heading mt-2 text-[clamp(1.75rem,3.4vw,2.75rem)] leading-[1.12] text-foreground">
                  {name}
                </h1>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-secondary">
                  {artisan.name && artisan.name !== name && (
                    <span className="font-medium text-foreground">Crafted by {artisan.name}</span>
                  )}
                  {artisan.storeRegion && <span>{artisan.storeRegion}</span>}
                  <RatingBadge avgRating={artisan.avgRating} ratingCount={artisan.ratingCount} />
                </div>

                <LocalStorefrontBanner uid={uid} />

                {uid !== "local-studio" && artisan.storeBio && (
                  <RichText
                    html={artisan.storeBio}
                    className="mt-4 max-w-2xl text-base leading-7 text-secondary"
                  />
                )}

                {uid !== "local-studio" && specialties.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {specialties.map((specialty) => (
                      <Link
                        key={specialty}
                        href={`/explore?category=${encodeURIComponent(specialty)}`}
                        className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
                      >
                        {specialty}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Portfolio Stats & Actions Panel */}
            <aside className="rounded-xl border border-border bg-background p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <p className="eyebrow">Studio Record</p>
                <SharePortfolioButton uid={uid} studioName={name} />
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4">
                <div>
                  <dt className="text-xs text-muted">Works on view</dt>
                  <dd className="tabular-nums-price mt-0.5 text-xl font-semibold text-foreground">
                    {products.length}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Member since</dt>
                  <dd className="tabular-nums-price mt-0.5 text-xl font-semibold text-foreground">
                    {joinedYear}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Ready to ship</dt>
                  <dd className="tabular-nums-price mt-0.5 text-sm font-semibold text-foreground">
                    {readyCount} {readyCount === 1 ? "piece" : "pieces"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Commissions</dt>
                  <dd className="tabular-nums-price mt-0.5 text-sm font-semibold text-foreground">
                    {commissionCount} {commissionCount === 1 ? "work" : "works"}
                  </dd>
                </div>
              </dl>

              <p className="mt-4 border-t border-border pt-4 text-xs leading-5 text-secondary">
                Every piece commissioned or purchased from this portfolio credits {name} as the original maker and carries Handi escrow protection.
              </p>
            </aside>
          </div>
        </div>
      </section>

      {/* Exhibition / Works Grid */}
      <section className="container-page py-10 pb-24 sm:py-14 lg:pb-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Selected works</p>
            <h2 className="heading mt-1.5 text-2xl text-foreground sm:text-3xl">
              Portfolio by {name}
            </h2>
          </div>
          {products.length > 0 && (
            <span className="tabular-nums-price text-sm text-muted">
              {products.length} {products.length === 1 ? "piece" : "pieces"} available
            </span>
          )}
        </div>

        <LocalStorefrontListings uid={uid} initialProducts={products} artisanName={name} />
      </section>
    </div>
  );
}
