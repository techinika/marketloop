import { Hono } from "hono";

import { httpError } from "../lib/http";
import type { AppEnv } from "../types";

export const mediaRoutes = new Hono<AppEnv>();

/**
 * GET /media/*key
 * Serves a public upload object by key (product images/videos and studio logos).
 * Explicitly restricted to the `uploads/` prefix so private R2 prefixes
 * (such as `id-documents/` KYC files) can never be read through /media.
 */
mediaRoutes.get("/:key{.*}", async (c) => {
  const rawKey = c.req.param("key");
  if (!rawKey) return httpError(c, 400, "Missing key");

  let key: string;
  try {
    key = decodeURIComponent(rawKey);
  } catch {
    return httpError(c, 400, "Invalid key encoding");
  }

  if (key.includes("..") || key.includes("\\") || !key.startsWith("uploads/")) {
    return httpError(c, 403, "Access denied");
  }

  const object = await c.env.IMAGES.get(key);
  if (!object) return httpError(c, 404, "Not found");

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(object.body, { headers });
});
