import type { Metadata } from "next";
import Link from "next/link";

import { ArtisanCard } from "@/components/FeaturedArtisans";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { HandiDivider } from "@/components/HandiPattern";
import { EmptyState } from "@/components/ui/EmptyState";
import { DUMMY_ARTISANS } from "@/lib/dummyData";
import { fetchArtisans } from "@/lib/products";
import { absoluteUrl } from "@/lib/seo";
import type { ArtisanStorefront } from "@/types";

// Shops change over time — refresh the prerender rather than freezing it.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Artisan Shops — Meet the Makers",
  description:
    "Browse African artisans and studios behind every piece on Handi — weavers, Imigongo artists, carvers, and beadworkers with verifiable shops.",
  alternates: { canonical: "/artisan" },
  openGraph: {
    title: "Artisan Shops — Meet the Makers",
    description: "Browse the African artisans and studios behind every handmade craft on Handi.",
    url: "/artisan",
    type: "website",
  },
};

export default async function ArtisansPage() {
  let artisans: ArtisanStorefront[] = DUMMY_ARTISANS;
  try {
    const real = await fetchArtisans(24);
    if (real.length > 0) artisans = real;
  } catch {
    // API unreachable at request time — fall back to demo shops.
  }

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Artisan shops on Handi",
    description:
      "African artisans and studios selling handmade craft on Handi — weavers, Imigongo artists, carvers, and beadworkers.",
    url: absoluteUrl("/artisan"),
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
            ]}
          />
          <p className="mt-6 text-xs font-medium uppercase tracking-wide text-accent-strong">
            The makers
          </p>
          <h1 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
            Artisan shops
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-secondary">
            Every piece on Handi comes from a named, verifiable maker. Meet the
            weavers, Imigongo artists, carvers, and beadworkers behind the work —
            then commission straight from their shop.
          </p>
        </div>
      </section>

      <section className="container-page py-10 pb-24 sm:py-14 lg:pb-14">
        <div className="flex items-end justify-between gap-4">
          <h2 className="heading text-2xl text-foreground sm:text-3xl">
            Shops to explore
          </h2>
          <span className="text-sm text-muted">
            {artisans.length} {artisans.length === 1 ? "shop" : "shops"}
          </span>
        </div>

        <HandiDivider className="mt-4 max-w-6xl" />

        {artisans.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon="users"
              title="No shops listed yet"
              description="As artisans join Handi their storefronts will appear here."
            >
              <Link href="/sell/new" className="btn btn-secondary">
                Start selling
              </Link>
            </EmptyState>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {artisans.map((artisan) => (
              <ArtisanCard key={artisan.uid} artisan={artisan} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
