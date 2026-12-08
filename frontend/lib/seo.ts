import { siteUrl } from "@/lib/env";

/** One step in a breadcrumb trail. `path` is root-relative ("/c/pottery"). */
export interface Crumb {
  name: string;
  path: string;
}

/** Builds an absolute canonical URL from a root-relative path. */
export function absoluteUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${siteUrl}${path === "/" ? "" : path.startsWith("/") ? path : `/${path}`}`;
}

/** schema.org BreadcrumbList for a trail of crumbs (Home is added by callers). */
export function breadcrumbSchema(crumbs: Crumb[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/** schema.org Organization for the brand entity (name, logo, socials). */
export function organizationSchema(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Handi",
    url: siteUrl,
    logo: `${siteUrl}/icon.svg`,
    description:
      "Handi connects buyers directly with African artisans for woven baskets, Imigongo art, wood carvings, and beadwork with escrow protection.",
  };
}
