import { isInlineMedia, mediaUrl } from "@/lib/publicApi";
import { cn } from "@/lib/cn";

/**
 * Exact geometric match to `/app/icon.svg` (terracotta #C1622D badge + #FBF8F3 monogram).
 */
export function HandiLogo({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#C1622D" />
      <path
        d="M17 16v32M47 16v32M17 32h30"
        stroke="#FBF8F3"
        strokeWidth="7"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function sellerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "HS";
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Seller brand lockup carrying the seller's logo (or bespoke monogram seal),
 * brand/store name, maker name, and workshop region.
 */
export function SellerBrandMark({
  storeName,
  artisanName,
  logoUrl,
  region,
  size = "md",
  className,
}: {
  storeName?: string | null;
  artisanName?: string | null;
  logoUrl?: string | null;
  region?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const displayBrand = storeName?.trim() || artisanName?.trim() || "Artisan Studio";
  const displayMaker = artisanName?.trim();
  const showSeparateMaker =
    Boolean(displayMaker) &&
    displayMaker!.toLowerCase() !== displayBrand.toLowerCase();

  const dimClass =
    size === "lg" ? "size-14 text-base" : size === "sm" ? "size-9 text-xs" : "size-11 text-sm";

  const resolvedLogo = logoUrl ? mediaUrl(logoUrl) : null;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      {resolvedLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedLogo}
          alt={displayBrand}
          className={cn(
            dimClass,
            "shrink-0 rounded-xl border border-border bg-surface object-cover",
            isInlineMedia(resolvedLogo) ? "" : "",
          )}
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            dimClass,
            "flex shrink-0 items-center justify-center rounded-xl border border-[#C1622D]/25 bg-[#FBF8F3] font-serif font-semibold text-[#C1622D]",
          )}
        >
          {sellerInitials(displayBrand)}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate font-semibold text-foreground leading-tight">{displayBrand}</p>
        {showSeparateMaker && (
          <p className="mt-0.5 truncate text-xs text-secondary">
            Maker: {displayMaker}
          </p>
        )}
        {region && (
          <p className="truncate text-[11px] text-muted">{region}</p>
        )}
      </div>
    </div>
  );
}
