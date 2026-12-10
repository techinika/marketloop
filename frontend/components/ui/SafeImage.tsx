"use client";

import { useState } from "react";
import Image from "next/image";

import { cn } from "@/lib/cn";
import { isInlineMedia } from "@/lib/publicApi";

export interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  fill?: boolean;
  width?: number;
  height?: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
  fallbackLabel?: string;
}

/**
 * Resilient image component for product photos and artisan portraits.
 * Automatically disables Next optimization for inline/local media, sends
 * `no-referrer` for cross-origin URLs, and falls back to a clean craft motif
 * if loading fails so broken-image icons never appear.
 */
export function SafeImage({
  src,
  alt,
  fill,
  width,
  height,
  sizes,
  priority,
  className,
  fallbackLabel,
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const trimmed = typeof src === "string" ? src.trim() : "";
  const isInvalid = !trimmed || failedSrc === trimmed;

  if (isInvalid) {
    return (
      <div
        role="img"
        aria-label={alt || fallbackLabel || "Handcrafted piece"}
        className={cn(
          "flex h-full w-full flex-col items-center justify-center bg-surface-muted text-muted select-none",
          fill ? "absolute inset-0" : "",
          className,
        )}
      >
        <svg
          viewBox="0 0 40 40"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          className="size-8 opacity-45"
          aria-hidden="true"
        >
          <path d="M12 16c0-4.4 3.6-8 8-8s8 3.6 8 8" />
          <path d="M9 17h22l-2.4 13.5a2 2 0 0 1-2 1.5H13.4a2 2 0 0 1-2-1.5L9 17Z" />
          <path d="M13 22h14" />
          <path d="M14 27h12" />
        </svg>
        {fallbackLabel && (
          <span className="mt-1.5 px-2 text-center text-[10px] font-medium uppercase tracking-wider text-muted/80">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <Image
      src={trimmed}
      alt={alt}
      fill={fill}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      sizes={sizes}
      priority={priority}
      unoptimized={isInlineMedia(trimmed)}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(trimmed)}
      className={className}
    />
  );
}
