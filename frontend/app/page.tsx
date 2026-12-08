import type { Metadata } from "next";
import Link from "next/link";

import { HeroGallery } from "@/components/HeroGallery";
import { HomeCatalogSection } from "@/components/HomeCatalogSection";
import { FeaturedArtisans } from "@/components/FeaturedArtisans";
import { fetchArtisans, fetchFeed } from "@/lib/products";
import {
  DUMMY_ARTISANS,
  DUMMY_PRODUCTS,
  withDummyProducts,
} from "@/lib/dummyData";

export const metadata: Metadata = {
  title: "Handi — African Handcrafts, Straight From the Maker",
  description:
    "Discover authentic African handcrafts — woven baskets, Imigongo art, wood carvings, jewelry and textiles. Easy to buy, simple to sell, protected by escrow.",
  alternates: { canonical: "/" },
};

export const revalidate = 60;

export default async function Home() {
  let featuredProducts = DUMMY_PRODUCTS.slice(0, 9);
  let artisans = DUMMY_ARTISANS;
  try {
    const [feed, realArtisans] = await Promise.all([
      fetchFeed({ sortBy: "newest", page: 1, pageSize: 9 }),
      fetchArtisans(3),
    ]);
    featuredProducts = withDummyProducts(feed.products, DUMMY_PRODUCTS).slice(0, 9);
    artisans = withDummyProducts(realArtisans, DUMMY_ARTISANS).slice(0, 3);
  } catch {
    // Fall back to curated sample crafts when API is unavailable.
  }

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Handi",
    url: "/",
    description: metadata.description,
  };

  return (
    <div className="flex-1">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
      />

      {/* Section 1: Calm Editorial Split Hero */}
      <section className="border-b border-border bg-surface">
        <div className="container-page grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-2 lg:gap-14">
          <div className="max-w-xl">
            <p className="text-xs font-medium tracking-wide text-muted">
              Handmade in Africa · Direct from the artisan
            </p>
            <h1 className="heading mt-4 text-4xl leading-[1.12] text-foreground sm:text-5xl">
              African handcrafts, made by real hands.
            </h1>
            <p className="mt-5 text-base leading-7 text-secondary sm:text-lg">
              Buy woven baskets, carved wood, Imigongo art, and beadwork directly from the maker — or list your own craft in under a minute.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/explore" className="btn btn-primary">
                Browse crafts
              </Link>
              <Link href="/sell/new" className="btn btn-secondary">
                Sell a craft
              </Link>
            </div>
            <p className="mt-6 text-xs text-muted">
              Escrow-protected checkout · MTN MoMo, Airtel Money &amp; Card
            </p>
          </div>

          <HeroGallery products={featuredProducts} />
        </div>
      </section>

      {/* Section 2: Interactive Handcrafted Collection */}
      <HomeCatalogSection products={featuredProducts} />

      {/* Section 3: Meet the Makers */}
      <FeaturedArtisans artisans={artisans} />

      {/* Section 4: Simple Promise & Seller Invitation */}
      <section className="border-t border-border bg-background py-16">
        <div className="container-page grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <h2 className="heading text-3xl text-foreground sm:text-4xl">
              Simple for buyers. Fair for makers.
            </h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-3">
              <div>
                <p className="text-sm font-semibold text-foreground">01. Pick a piece</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Choose from ready-to-ship crafts or order a custom piece.
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">02. Pay safely</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Your money stays held in escrow via MoMo or card until delivery.
                </p>
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">03. Support craft</p>
                <p className="mt-1.5 text-sm leading-6 text-secondary">
                  Artisans receive their payout cleanly once your piece arrives.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface p-8">
            <h3 className="heading text-2xl text-foreground">
              Are you an artisan?
            </h3>
            <p className="mt-2 text-sm leading-6 text-secondary">
              Share your work with buyers everywhere. Upload photos, set your price, and start receiving orders right away.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/sell/new" className="btn btn-primary">
                Start selling
              </Link>
              <Link href="/sell/my-listings" className="btn btn-secondary">
                Manage listings
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
