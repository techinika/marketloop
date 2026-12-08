/**
 * Centralized access to public env vars (Next.js inlines `NEXT_PUBLIC_*` at
 * build time). Every value is normalized safely so SSR / metadata never throws.
 */

function normalizeSiteUrl(raw: string | undefined): string {
  const candidate = raw?.trim();
  if (!candidate) return "https://handi.studio";
  const withScheme =
    candidate.startsWith("http://") || candidate.startsWith("https://")
      ? candidate
      : `https://${candidate}`;
  try {
    return new URL(withScheme).toString().replace(/\/+$/, "");
  } catch {
    return "https://handi.studio";
  }
}

export const siteUrl = normalizeSiteUrl(
  process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined),
);

function normalizeApiUrl(raw: string | undefined): string {
  const candidate = raw?.trim() || "http://localhost:8787";
  try {
    return new URL(candidate).toString().replace(/\/+$/, "");
  } catch {
    return "http://localhost:8787";
  }
}

export const apiBaseUrl = normalizeApiUrl(process.env.NEXT_PUBLIC_API_BASE_URL);
