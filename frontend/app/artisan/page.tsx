import type { Metadata } from "next";
import Link from "next/link";

import { ArtisanCard } from "@/components/FeaturedArtisans";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { EmptyState } from "@/components/ui/EmptyState";
import { fetchArtisans } from "@/lib/products";
import { absoluteUrl } from "@/lib/seo";
import type { ArtisanStorefront } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Artisan Portfolios — Meet the Makers",
  description:
    "Browse African artisans and studios behind every piece on Handi — weavers, Imigongo artists, carvers, and beadworkers with public craft portfolios.",
  alternates: { canonical: "/artisan" },
  openGraph: {
    title: "Artisan Portfolios — Meet the Makers",
    description: "Browse the African artisans and studios behind every handmade craft on Handi.",
    url: "/artisan",
    type: "website",
  },
};

export default async function ArtisansPage() {
  let artisans: ArtisanStorefront[] = [];
  try {
    artisans = await fetchArtisans(24);
  } catch {
    artisans = [];
  }

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Artisan portfolios on Handi",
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
          <p className="eyebrow mt-6 text-accent-strong">
            Maker directory
          </p>
          <h1 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
            Artisan studios &amp; portfolios
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-secondary">
            Every work on Handi is attributed permanently to a named artisan studio. Explore their portfolios, philosophies, and ready-to-ship or bespoke collections.
          </p>
        </div>
      </section>

      <section className="container-page py-10 pb-24 sm:py-14 lg:pb-16">
        <div className="flex items-end justify-between gap-4 border-b border-border pb-4">
          <h2 className="heading text-2xl text-foreground sm:text-3xl">
            Studios on Handi
          </h2>
          <span className="tabular-nums-price text-sm text-muted">
            {artisans.length} {artisans.length === 1 ? "studio" : "studios"}
          </span>
        </div>

        {artisans.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              icon="users"
              title="No studios listed yet"
              description="As artisans set up their storefronts, their public portfolios will appear here."
            >
              <Link href="/sell/new" className="btn btn-secondary">
                Open your studio
              </Link>
            </EmptyState>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {artisans.map((artisan) => (
              <ArtisanCard key={artisan.uid} artisan={artisan} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
