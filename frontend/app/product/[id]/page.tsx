import type { Metadata } from "next";
import { cache, Suspense } from "react";

import { ProductDetail } from "@/components/ProductDetail";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { ProductDetailSkeleton } from "@/components/ui/Skeleton";
import { formatPrice, mediaUrl } from "@/lib/publicApi";
import { categoryToSlug } from "@/lib/categoryMeta";
import { fetchBidSummary, fetchProduct } from "@/lib/products";
import { absoluteUrl } from "@/lib/seo";
import { stripHtml } from "@/lib/html";
import type { BidSummary, ProductDetail as ProductDetailData } from "@/types";

type ProductInitial = {
  productDetail: ProductDetailData;
  bidSummary: BidSummary | null;
};

const getProductCached = cache(async (id: string) => fetchProduct(id));

/** JSON-LD Product schema for search-result rich snippets. */
function productSchema(data: ProductDetailData): Record<string, unknown> {
  const { product, artisan } = data;
  const priceCurrency = product.priceCurrency;
  const soldOut =
    product.status !== "active" ||
    (product.productType === "ready_to_ship" && (product.quantityAvailable ?? 0) <= 0);
  const productUrl = absoluteUrl(`/product/${product.id}`);

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: stripHtml(product.description).slice(0, 500),
    image: product.images.map((key) => {
      const url = mediaUrl(key);
      return url.startsWith("/") ? absoluteUrl(url) : url;
    }),
    category: product.category,
    sku: product.id,
    url: productUrl,
    itemCondition: "https://schema.org/NewCondition",
    brand: {
      "@type": "Brand",
      name: artisan.name,
    },
    ...(product.materials?.length ? { material: product.materials.join(", ") } : {}),
    ...(artisan.avgRating && artisan.ratingCount > 0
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
      price: product.priceAmount,
      priceCurrency,
      availability: soldOut
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
      url: productUrl,
      seller: {
        "@type": "Person",
        name: artisan.name,
      },
    },
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const { product } = await getProductCached(id);
    const shortTitle =
      product.title.length > 38 ? `${product.title.slice(0, 35).trim()}…` : product.title;
    const title = `${shortTitle} (${formatPrice(product.priceAmount, product.priceCurrency)})`;
    const rawDesc = stripHtml(product.description).trim();
    const description =
      rawDesc.length >= 120
        ? rawDesc.slice(0, 160)
        : `${rawDesc}${rawDesc ? " " : ""}Handmade ${product.category.toLowerCase()} with escrow-protected delivery on Handi.`.slice(
            0,
            160,
          );
    const image = product.images[0] ? mediaUrl(product.images[0]) : "/opengraph-image";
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
    if (id.startsWith("local-")) {
      return { title: "Handcraft Listing", robots: { index: false } };
    }
    return { title: "Product not found", robots: { index: false } };
  }
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let initial: ProductInitial | null = null;
  try {
    const productDetail = await getProductCached(id);
    const bidSummary = productDetail.product.isBiddingEnabled
      ? await fetchBidSummary(id)
      : null;
    initial = { productDetail, bidSummary };
  } catch {
    initial = null;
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
                name: initial.productDetail.product.category,
                path: `/c/${categoryToSlug(initial.productDetail.product.category)}`,
              },
              { name: initial.productDetail.product.title, path: `/product/${id}` },
            ]}
          />
        </div>
      )}
      <Suspense fallback={<ProductDetailSkeleton />}>
        <ProductDetail initial={initial} />
      </Suspense>
    </>
  );
}
