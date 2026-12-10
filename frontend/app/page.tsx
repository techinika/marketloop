import type { Metadata } from "next";
import Link from "next/link";

import { HeroGallery } from "@/components/HeroGallery";
import { HomeCatalogSection } from "@/components/HomeCatalogSection";
import { FeaturedArtisans } from "@/components/FeaturedArtisans";
import { SellerInviteCard } from "@/components/SellerInviteCard";
import { JsonLd } from "@/components/JsonLd";
import { siteUrl } from "@/lib/env";
import { fetchArtisans, fetchFeed } from "@/lib/products";
import type { ArtisanStorefront, Product } from "@/types";

export const metadata: Metadata = {
  title: "Handi — African Handcrafts Direct From Artisans",
  description:
    "Shop authentic African handcrafts — woven baskets, Imigongo art, wood carvings, and beadwork. Easy to buy, simple to sell, protected by escrow.",
  alternates: { canonical: "/" },
};

export const dynamic = "force-dynamic";

export default async function Home() {
  let featuredProducts: Product[] = [];
  let artisans: ArtisanStorefront[] = [];
  try {
    const [feed, realArtisans] = await Promise.all([
      fetchFeed({ sortBy: "newest", page: 1, pageSize: 9 }),
      fetchArtisans(3),
    ]);
    featuredProducts = feed.products.slice(0, 9);
    artisans = realArtisans.slice(0, 3);
  } catch {
    // Render cleanly with empty catalog when API is unreachable.
  }

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Handi",
    url: siteUrl,
    description: metadata.description,
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/explore?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <div className="flex-1">
      <JsonLd data={websiteSchema} />

      {/* Editorial Split Hero */}
      <section className="border-b border-border bg-surface">
        <div className="container-page grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div className="max-w-xl">
            <p className="eyebrow text-accent-strong">
              Handmade in Africa · Direct from the maker
            </p>
            <h1 className="heading mt-4 text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[1.08] text-foreground">
              African handcrafts, made by real hands.
            </h1>
            <p className="mt-5 text-base leading-7 text-secondary sm:text-lg">
              Acquire woven baskets, carved wood, Imigongo geometric panels, and beadwork straight from the artisan who created them — protected by escrow from studio to doorstep.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/explore" className="btn btn-primary">
                Browse crafts
              </Link>
              <Link href="/artisan" className="btn btn-secondary">
                Explore artisan portfolios
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-border pt-6 text-xs">
              <div>
                <p className="font-semibold text-foreground">Named creators</p>
                <p className="mt-0.5 text-muted">Full provenance per piece</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">Escrow safety</p>
                <p className="mt-0.5 text-muted">Paid out upon delivery</p>
              </div>
              <div>
                <p className="font-semibold text-foreground">MoMo &amp; Card</p>
                <p className="mt-0.5 text-muted">RWF &amp; USD supported</p>
              </div>
            </div>
          </div>

          <HeroGallery products={featuredProducts} />
        </div>
      </section>

      {/* Curated Collection */}
      <HomeCatalogSection products={featuredProducts} />

      {/* Featured Maker Portfolios */}
      <FeaturedArtisans artisans={artisans} />

      {/* Provenance & Studio Invitation */}
      <section className="border-t border-border bg-background py-16 sm:py-20">
        <div className="container-page grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow">How Handi works</p>
            <h2 className="heading mt-2 text-3xl text-foreground sm:text-4xl">
              Simple for collectors. Fair for makers.
            </h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              <div className="border-t border-border pt-4">
                <p className="font-mono text-xs text-muted">01</p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">Choose or commission</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Select ready-to-ship crafts or commission made-to-order pieces with custom notes.
                </p>
              </div>
              <div className="border-t border-border pt-4">
                <p className="font-mono text-xs text-muted">02</p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">Escrow protection</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Funds are held safely via MTN MoMo, Airtel Money, or card until your piece arrives.
                </p>
              </div>
              <div className="border-t border-border pt-4">
                <p className="font-mono text-xs text-muted">03</p>
                <p className="mt-1.5 text-sm font-semibold text-foreground">Creator credited always</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Every listing and invoice carries the artisan&apos;s permanent studio signature and portfolio link.
                </p>
              </div>
            </div>
          </div>

          <SellerInviteCard />
        </div>
      </section>
    </div>
  );
}
