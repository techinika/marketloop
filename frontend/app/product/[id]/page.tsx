import type { Metadata } from "next";
import { cache, Suspense } from "react";

import { ProductDetail } from "@/components/ProductDetail";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { ProductDetailSkeleton } from "@/components/ui/Skeleton";
import { ApiError, formatPrice, mediaUrl } from "@/lib/publicApi";
import { categoryToSlug } from "@/lib/categoryMeta";
import { fetchBidSummary, fetchProduct } from "@/lib/products";
import { absoluteUrl } from "@/lib/seo";
import { stripHtml } from "@/lib/html";
import type { BidSummary, ProductDetail as ProductDetailData } from "@/types";

export const dynamic = "force-dynamic";

type ProductInitial = {
  productDetail: ProductDetailData;
  bidSummary: BidSummary | null;
};

type CachedResult = {
  detail: ProductDetailData | null;
  notFound: boolean;
};

const getProductCached = cache(async (id: string): Promise<CachedResult> => {
  if (!id || id.startsWith("local-")) {
    return { detail: null, notFound: false };
  }
  try {
    const detail = await fetchProduct(id);
    return { detail, notFound: false };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return { detail: null, notFound: true };
    }
    return { detail: null, notFound: false };
  }
});

/** JSON-LD Product schema for search-result rich snippets. */
function productSchema(data: ProductDetailData): Record<string, unknown> {
  const { product, artisan } = data;
  const priceCurrency = product.priceCurrency || "RWF";
  const priceAmount = typeof product.priceAmount === "number" ? product.priceAmount : 0;
  const title = product.title || "Handcrafted piece";
  const category = product.category || "Other Handmade";
  const artisanName =
    artisan?.storeName?.trim() ||
    product.artisanStoreName?.trim() ||
    artisan?.name ||
    product.artisanName ||
    "Handi Artisan";
  const soldOut =
    product.status !== "active" ||
    (product.productType === "ready_to_ship" && (product.quantityAvailable ?? 0) <= 0);
  const productUrl = absoluteUrl(`/product/${product.id}`);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    description: stripHtml(product.description ?? "").slice(0, 500),
    image: (Array.isArray(product.images) ? product.images : []).map((key) => {
      const url = mediaUrl(key);
      return url.startsWith("/") ? absoluteUrl(url) : url;
    }),
    category,
    sku: product.sku?.trim() || product.id,
    url: productUrl,
    itemCondition: "https://schema.org/NewCondition",
    brand: {
      "@type": "Brand",
      name: artisanName,
    },
    ...(product.materials?.length ? { material: product.materials.join(", ") } : {}),
    ...(artisan?.avgRating && (artisan.ratingCount ?? 0) > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Number(artisan.avgRating.toFixed(1)),
            reviewCount: artisan.ratingCount,
          },
        }
      : {}),
    offers: {
      "@type": "Offer",
      price: priceAmount,
      priceCurrency,
      availability: soldOut
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
      url: productUrl,
      seller: {
        "@type": "Person",
        name: artisanName,
      },
    },
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  try {
    const { id } = await params;
    const { detail } = await getProductCached(id);
    if (!detail) {
      return { title: "Handi", robots: { index: false, follow: false } };
    }
    const { product } = detail;
    const rawTitle = product.title || "Handcrafted piece";
    const category = product.category || "Handcrafted";
    const priceAmount = typeof product.priceAmount === "number" ? product.priceAmount : 0;
    const shortTitle =
      rawTitle.length > 38 ? `${rawTitle.slice(0, 35).trim()}…` : rawTitle;
    const title = `${shortTitle} (${formatPrice(priceAmount, product.priceCurrency)})`;
    const rawDesc = stripHtml(product.description ?? "").trim();
    const description =
      rawDesc.length >= 120
        ? rawDesc.slice(0, 160)
        : `${rawDesc}${rawDesc ? " " : ""}Handmade ${category.toLowerCase()} with escrow-protected delivery on Handi.`.slice(
            0,
            160,
          );
    const firstImage = Array.isArray(product.images) ? product.images[0] : undefined;
    const image = firstImage ? mediaUrl(firstImage) : "/opengraph-image";
    return {
      title,
      description,
      alternates: { canonical: `/product/${id}` },
      openGraph: {
        title,
        description,
        url: `/product/${id}`,
        images: [
          {
            url: image,
            width: image === "/opengraph-image" ? 1200 : undefined,
            height: image === "/opengraph-image" ? 630 : undefined,
            alt: product.title,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image],
      },
      other: {
        "product:category": product.category,
        "product:price:amount": String(product.priceAmount),
        "product:price:currency": product.priceCurrency,
      },
    };
  } catch {
    return { title: "Handi", robots: { index: false, follow: false } };
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { detail, notFound } = await getProductCached(id);

  if (notFound) {
    return null;
  }

  let initial: ProductInitial | null = null;
  if (detail) {
    let bidSummary: BidSummary | null = null;
    if (detail.product.isBiddingEnabled) {
      try {
        bidSummary = await fetchBidSummary(id);
      } catch {
        bidSummary = null;
      }
    }
    initial = { productDetail: detail, bidSummary };
  }

  return (
    <>
      {initial && <JsonLd data={productSchema(initial.productDetail)} />}
      {initial && (
        <div className="container-page pt-6">
          <Breadcrumbs
            items={[
              { name: "Home", path: "/" },
              { name: "Discover", path: "/explore" },
              {
                name: initial.productDetail.product.category || "Other Handmade",
                path: `/c/${categoryToSlug(initial.productDetail.product.category || "Other Handmade")}`,
              },
              { name: initial.productDetail.product.title || "Craft", path: `/product/${id}` },
            ]}
          />
        </div>
      )}
      <Suspense fallback={<ProductDetailSkeleton />}>
        <ProductDetail initial={initial} serverNotFound={notFound} />
      </Suspense>
    </>
  );
}
