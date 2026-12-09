import { Hono } from "hono";
import { cors } from "hono/cors";

import { processExpiredOrders } from "./lib/escrow";
import { validateEnv } from "./lib/env";
import type { AppEnv, Env } from "./types";
import { adminRoutes } from "./routes/admin";
import { artisanRoutes } from "./routes/artisans";
import { authRoutes } from "./routes/auth";
import { bidRoutes } from "./routes/bids";
import { mediaRoutes } from "./routes/media";
import { notificationRoutes } from "./routes/notifications";
import { orderRoutes } from "./routes/orders";
import { productBidRoutes } from "./routes/product-bids";
import { productRoutes } from "./routes/products";
import { uploadRoutes } from "./routes/uploads";
import { verificationRoutes } from "./routes/verifications";
import { walletRoutes } from "./routes/wallet";
import { webhookRoutes } from "./routes/webhooks";

const app = new Hono<AppEnv>();

app.use("*", cors());

app.onError((err, c) => {
  console.error("Unhandled worker error:", err);
  return c.json({ error: "Internal server error" }, 500);
});

app.get("/health", (c) => {
  // Bindings + secrets are validated here (cheap, cold-path) so a
  // misconfigured deployment reports itself instead of failing on the first
  // real request. See lib/env.ts.
  const problems = validateEnv(c.env);
  if (problems.length > 0) {
    return c.json({ status: "degraded", problems }, 500);
  }
  return c.json({ status: "ok" });
});

app.route("/auth", authRoutes);
app.route("/uploads", uploadRoutes);
app.route("/media", mediaRoutes);
app.route("/products", productRoutes);
app.route("/products", productBidRoutes);
app.route("/artisans", artisanRoutes);
app.route("/bids", bidRoutes);
app.route("/orders", orderRoutes);
app.route("/wallet", walletRoutes);
app.route("/verifications", verificationRoutes);
app.route("/webhooks", webhookRoutes);
app.route("/notifications", notificationRoutes);
app.route("/admin", adminRoutes);

app.get("/", (c) =>
  c.json({ name: "handi-workers", message: "API is running" }),
);

export default app;

/**
 * Cron Trigger (hourly, see wrangler.toml): auto-refunds orders still held
 * past their delivery deadline without both parties confirming. Exported
 * separately so the Hono app stays the default export (tests call app.request).
 */
export const scheduled = (controller: ScheduledController, env: Env, ctx: ExecutionContext) => {
  ctx.waitUntil(processExpiredOrders(env));
};
