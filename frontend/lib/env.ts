/**
 * Centralized access to public env vars (Next.js inlines `NEXT_PUBLIC_*` at
 * build time). Every value has a sensible default so the app still runs in
 * local dev and preview deployments without extra setup.
 */

const rawSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  process.env.APP_URL ??
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ??
  "https://handi.studio";

export const siteUrl = rawSiteUrl.replace(/\/+$/, "");

export const apiBaseUrl =
  (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8787").replace(/\/+$/, "");
