import { createMiddleware } from "hono/factory";

import { httpError } from "../lib/http";
import type { AppEnv } from "../types";

export interface RateLimitOptions {
  /** Logical bucket name (e.g. "phone-otp", "presign", "orders"). */
  bucket: string;
  /** Max requests allowed per window per client IP. */
  limit: number;
  /** Window duration in seconds (minimum 60 for Cloudflare KV TTL). */
  windowSeconds: number;
}

interface CounterRecord {
  count: number;
  resetAt: number;
}

function clientIdentifier(c: { req: { header: (name: string) => string | undefined } }): string {
  const cfIp = c.req.header("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return "unknown";
}

/**
 * Lightweight fixed-window rate limiter backed by `OTP_KV`.
 * Gracefully passes through when `OTP_KV` is not bound (e.g., isolated unit tests).
 */
export function rateLimit(opts: RateLimitOptions) {
  const ttlSeconds = Math.max(60, Math.floor(opts.windowSeconds));
  return createMiddleware<AppEnv>(async (c, next) => {
    const kv = c.env.OTP_KV;
    if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
      await next();
      return;
    }

    const now = Date.now();
    const windowSlot = Math.floor(now / (ttlSeconds * 1000));
    const key = `rl:${opts.bucket}:${clientIdentifier(c)}:${windowSlot}`;

    try {
      const existing = await kv.get<CounterRecord>(key, "json");
      const count = existing ? existing.count + 1 : 1;
      const resetAt = existing?.resetAt ?? (windowSlot + 1) * ttlSeconds * 1000;

      if (count > opts.limit) {
        const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1000));
        c.header("Retry-After", String(retryAfter));
        return httpError(c, 429, "Too many requests — please wait a moment and try again", {
          retryAfterSeconds: retryAfter,
        });
      }

      const remainingTtl = Math.max(60, Math.ceil((resetAt - now) / 1000));
      await kv.put(key, JSON.stringify({ count, resetAt }), { expirationTtl: remainingTtl });
    } catch (err) {
      // Rate-limit store glitches shouldn't take down checkout/uploads.
      console.warn(`rateLimit(${opts.bucket}) error:`, err);
    }

    await next();
  });
}
