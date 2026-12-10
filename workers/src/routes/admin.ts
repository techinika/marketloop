import { Hono } from "hono";
import type { Context } from "hono";

import { firestoreFromEnv, type QueryFilter, type WithId } from "../lib/firestore";
import { releaseToArtisan } from "../lib/escrow";
import { httpError } from "../lib/http";
import { adjustMadeToOrderSlots, restoreReadyToShipStock } from "../lib/inventory";
import { listMessages } from "../lib/messages";
import { createNotification } from "../lib/notify";
import { presignUrl } from "../lib/r2-presign";
import { adminAuthMiddleware } from "../middleware/admin";
import type { AuthUser } from "../lib/firebase-auth";
import {
  collections,
  type IdDocumentType,
  type Order,
  type Product,
  type User,
  type WalletTransaction,
} from "../models";
import type { Env } from "../types";

export type AdminRoutesEnv = {
  Bindings: Env;
  Variables: { user: AuthUser; adminUser: WithId<User> };
};

export const adminRoutes = new Hono<AdminRoutesEnv>();

adminRoutes.use("*", adminAuthMiddleware);

const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

/** True when an order needs an admin's eyes: a party reported a dispute,
 * USD refunds waiting on the provider, or held orders approaching their
 * delivery deadline. Disputes are pinned above the others. */
function needsAttentionFor(order: Order & { id: string }): boolean {
  if (order.hasDispute === true) return true;
  if (order.escrowStatus === "refund_requested" && order.currency === "USD") return true;
  if (order.escrowStatus === "held" && order.deliveryDeadline) {
    const ms = new Date(order.deliveryDeadline).getTime() - Date.now();
    if (ms > 0 && ms <= REMINDER_WINDOW_MS) return true;
  }
  return false;
}

/** Disputes outrank refunds and deadline reminders in the attention sort. */
function attentionRank(order: Order & { id: string }): number {
  if (order.hasDispute === true) return 2;
  if (order.escrowStatus === "refund_requested" && order.currency === "USD") return 1;
  if (order.escrowStatus === "held" && order.deliveryDeadline) {
    const ms = new Date(order.deliveryDeadline).getTime() - Date.now();
    if (ms > 0 && ms <= REMINDER_WINDOW_MS) return 1;
  }
  return 0;
}

async function parseBody(c: Context<AdminRoutesEnv>): Promise<Record<string, unknown>> {
  try {
    return (await c.req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** GET /admin/orders — all orders, filterable by escrowStatus, needs-attention pinned first. */
adminRoutes.get("/orders", async (c) => {
  const status = (c.req.query("status") ?? "").trim();
  const parsedPage = Number.parseInt(c.req.query("page") ?? "1", 10);
  const parsedPageSize = Number.parseInt(c.req.query("pageSize") ?? "50", 10);
  const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
  const pageSize = Math.min(100, Math.max(1, Number.isFinite(parsedPageSize) ? parsedPageSize : 50));

  const db = firestoreFromEnv(c.env);
  const shouldIncludeDisputes = page === 1 && (!status || status === "held");
  const [baseOrders, disputedOrders] = await Promise.all([
    db.queryCollection<Order>(collections.orders, {
      filters: status ? [{ field: "escrowStatus", op: "==", value: status }] : [],
      orderBy: { field: "createdAt", direction: "DESCENDING" },
      offset: (page - 1) * pageSize,
      limit: pageSize,
    }),
    shouldIncludeDisputes
      ? db.queryCollection<Order>(collections.orders, {
          filters: [{ field: "hasDispute", op: "==", value: true }],
          orderBy: { field: "createdAt", direction: "DESCENDING" },
          limit: 50,
        })
      : Promise.resolve([]),
  ]);

  const seenOrderIds = new Set(baseOrders.map((o) => o.id));
  const mergedDisputes = disputedOrders.filter(
    (o) => !seenOrderIds.has(o.id) && (!status || o.escrowStatus === status),
  );
  const orders = [...mergedDisputes, ...baseOrders];

  // Batch-read the referenced users + products once instead of 3 GETs per order.
  const [buyers, artisans, products] = await Promise.all([
    db.getManyDocs<User>([...new Set(orders.map((o) => o.buyerId))].map((id) => `${collections.users}/${id}`)),
    db.getManyDocs<User>([...new Set(orders.map((o) => o.artisanId))].map((id) => `${collections.users}/${id}`)),
    db.getManyDocs<Product>([...new Set(orders.map((o) => o.productId))].map((id) => `${collections.products}/${id}`)),
  ]);

  const rows = orders.map((order) => {
    const buyer = buyers.get(order.buyerId) ?? null;
    const artisan = artisans.get(order.artisanId) ?? null;
    const product = products.get(order.productId) ?? null;
    return {
      id: order.id,
      escrowStatus: order.escrowStatus,
      agreedAmount: order.agreedAmount,
      totalPaid: order.totalPaid,
      currency: order.currency,
      deliveryFee: order.deliveryFee,
      deliveryFeePayer: order.deliveryFeePayer,
      paymentProvider: order.paymentProvider,
      paymentReference: order.paymentReference,
      createdAt: order.createdAt,
      deliveryDeadline: order.deliveryDeadline,
      hasDispute: order.hasDispute === true,
      disputeReason: order.hasDispute === true ? (order.disputeReason ?? null) : null,
      buyer: buyer
        ? { uid: buyer.uid, name: buyer.name, email: buyer.email }
        : { uid: order.buyerId, name: "Unknown", email: null },
      artisan: artisan
        ? { uid: artisan.uid, name: artisan.name, email: artisan.email }
        : { uid: order.artisanId, name: "Unknown", email: null },
      product: product
        ? { id: product.id, title: product.title }
        : { id: order.productId, title: "Unknown" },
      needsAttention: needsAttentionFor(order),
      attentionRank: attentionRank(order),
    };
  });

  rows.sort(
    (a, b) => b.attentionRank - a.attentionRank || a.createdAt.localeCompare(b.createdAt),
  );

  return c.json({ orders: rows, page, pageSize });
});

/** GET /admin/orders/:id — full order detail plus linked wallet transactions. */
adminRoutes.get("/orders/:id", async (c) => {
  const id = c.req.param("id");
  if (!id) return httpError(c, 400, "Missing order id");

  const db = firestoreFromEnv(c.env);
  const order = await db.getDoc<Order>(`${collections.orders}/${id}`);
  if (!order) return httpError(c, 404, "Order not found");

  const [product, buyer, artisan, transactions, thread] = await Promise.all([
    db.getDoc<Product>(`${collections.products}/${order.productId}`),
    db.getDoc<User>(`${collections.users}/${order.buyerId}`),
    db.getDoc<User>(`${collections.users}/${order.artisanId}`),
    db.queryCollection<WalletTransaction>(collections.walletTransactions, {
      filters: [{ field: "orderId", op: "==", value: order.id }],
    }),
    listMessages(c.env, order.id, { limit: 200 }),
  ]);

  return c.json({ order, product, buyer, artisan, transactions, messages: thread.messages });
});

/**
 * POST /admin/orders/:id/mark-refunded — admin confirms (on the Pesapal
 * dashboard) that a requested refund was finalized. Moves the order to
 * "refunded" and, if the cron hadn't recorded it yet, adds the buyer's refund
 * wallet transaction.
 */
adminRoutes.post("/orders/:id/mark-refunded", async (c) => {
  const id = c.req.param("id");
  if (!id) return httpError(c, 400, "Missing order id");
  const body = await parseBody(c);
  const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim() : "";

  const db = firestoreFromEnv(c.env);
  const snap = await db.getDocWithTime<Order>(`${collections.orders}/${id}`);
  if (!snap) return httpError(c, 404, "Order not found");
  const order = snap.doc;
  if (order.escrowStatus !== "refund_requested") {
    return httpError(c, 409, "Only refund_requested orders can be marked refunded");
  }

  const now = new Date().toISOString();
  const updated = await db.updateDocIf<Order>(
    `${collections.orders}/${order.id}`,
    {
      escrowStatus: "refunded",
      inventoryRestored: true,
      adminAction: "mark-refunded",
      adminNote: adminNote || null,
      adminUid: c.get("adminUser").uid,
      adminActionAt: now,
      updatedAt: now,
    },
    snap.updateTime,
  );
  if (!updated) {
    return httpError(c, 409, "Order changed concurrently; please refresh and retry");
  }

  // Idempotency: the auto-refund cron already records a refund tx at request
  // time; don't double-count it when the admin confirms.
  const existingRefunds = await db.queryCollection<WalletTransaction>(collections.walletTransactions, {
    filters: [
      { field: "orderId", op: "==", value: order.id },
      { field: "type", op: "==", value: "refund" },
    ],
  });
  const refundedAmount = existingRefunds[0]?.amount ?? order.totalPaid;
  if (existingRefunds.length === 0) {
    await db.createDoc<WalletTransaction>(collections.walletTransactions, undefined, {
      userId: order.buyerId,
      orderId: order.id,
      type: "refund",
      amount: order.totalPaid,
      currency: order.currency,
      createdAt: now,
    });
  }

  if (order.inventoryRestored !== true) {
    if (order.productType === "ready_to_ship") {
      await restoreReadyToShipStock(c.env, order.productId, order.quantity ?? 1);
    } else {
      const product = await db.getDoc<Product>(`${collections.products}/${order.productId}`);
      if (product && product.status === "sold" && product.artisanId === order.artisanId) {
        await db.updateDoc<Product>(`${collections.products}/${order.productId}`, {
          status: "active",
          reservedBy: null,
          reservedUntil: null,
          updatedAt: now,
        });
      }
      await adjustMadeToOrderSlots(c.env, order.productId, -1);
    }
  }

  await createNotification(
    c.env,
    order.buyerId,
    "order_refunded",
    "Refund completed",
    `Your refund of ${refundedAmount} ${order.currency} for order ${order.id} was completed by the payment provider.`,
    { orderId: order.id, productId: order.productId },
  );

  return c.json({ order: updated });
});

/**
 * POST /admin/orders/:id/force-release — releases held funds to the artisan
 * wallet without both-party confirmation (admin verified delivery). Requires
 * an adminNote explaining why.
 */
adminRoutes.post("/orders/:id/force-release", async (c) => {
  const id = c.req.param("id");
  if (!id) return httpError(c, 400, "Missing order id");
  const body = await parseBody(c);
  const adminNote = typeof body.adminNote === "string" ? body.adminNote.trim() : "";
  if (!adminNote) {
    return httpError(c, 400, "adminNote is required to force-release funds");
  }

  const db = firestoreFromEnv(c.env);
  const order = await db.getDoc<Order>(`${collections.orders}/${id}`);
  if (!order) return httpError(c, 404, "Order not found");
  if (order.escrowStatus !== "held") {
    return httpError(c, 409, "Only held orders can be force-released");
  }
  if (order.finalAmount > 0 && order.finalPaid !== true) {
    return httpError(c, 409, "The remaining payment for this order hasn't been received yet");
  }

  const now = new Date().toISOString();
  // releaseToArtisan atomically flips held -> released, credits the wallet and
  // writes the transaction. It returns false when the order left "held" under
  // us (concurrent release/refund), so never credit twice.
  const released = await releaseToArtisan(c.env, order);
  if (!released) {
    return httpError(c, 409, "Order is no longer held in escrow");
  }

  const newRelease = await db.updateDoc<Order>(`${collections.orders}/${order.id}`, {
    buyerConfirmedDelivery: true,
    artisanConfirmedDelivery: true,
    adminAction: "force-release",
    adminNote,
    adminUid: c.get("adminUser").uid,
    adminActionAt: now,
    updatedAt: now,
  });

  return c.json({ order: newRelease });
});

/** GET /admin/users — paginated user list with wallet + listing/order counts. */
adminRoutes.get("/users", async (c) => {
  const search = (c.req.query("search") ?? "").trim().toLowerCase();
  const parsedPage = Number.parseInt(c.req.query("page") ?? "1", 10);
  const parsedPageSize = Number.parseInt(c.req.query("pageSize") ?? "50", 10);
  const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
  const pageSize = Math.min(100, Math.max(1, Number.isFinite(parsedPageSize) ? parsedPageSize : 50));

  const db = firestoreFromEnv(c.env);
  const users = await db.queryCollection<User>(collections.users, {
    orderBy: { field: "createdAt", direction: "DESCENDING" },
    limit: 500,
  });

  let filtered = users;
  if (search) {
    filtered = users.filter(
      (u) =>
        (u.name ?? "").toLowerCase().includes(search) ||
        (u.email ?? "").toLowerCase().includes(search),
    );
  }

  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
  const uidChunks: string[][] = [];
  for (let i = 0; i < slice.length; i += 10) {
    uidChunks.push(slice.slice(i, i + 10).map((u) => u.uid));
  }

  const [productChunks, orderChunks] = await Promise.all([
    Promise.all(
      uidChunks.map((chunk) =>
        db.queryCollection<Product>(collections.products, {
          filters: [{ field: "artisanId", op: "in", value: chunk }],
        }),
      ),
    ),
    Promise.all(
      uidChunks.map((chunk) =>
        db.queryCollection<Order>(collections.orders, {
          filters: [{ field: "buyerId", op: "in", value: chunk }],
        }),
      ),
    ),
  ]);

  const productCountByUid = new Map<string, number>();
  for (const list of productChunks) {
    for (const p of list) {
      productCountByUid.set(p.artisanId, (productCountByUid.get(p.artisanId) ?? 0) + 1);
    }
  }
  const orderCountByUid = new Map<string, number>();
  for (const list of orderChunks) {
    for (const o of list) {
      orderCountByUid.set(o.buyerId, (orderCountByUid.get(o.buyerId) ?? 0) + 1);
    }
  }

  const rows = slice.map((user) => ({
    uid: user.uid,
    name: user.name,
    email: user.email,
    photoUrl: user.photoUrl,
    phone: user.phone,
    walletBalance: user.walletBalance,
    createdAt: user.createdAt,
    isAdmin: user.isAdmin === true,
    productCount: productCountByUid.get(user.uid) ?? 0,
    orderCount: orderCountByUid.get(user.uid) ?? 0,
  }));

  return c.json({ users: rows, total: filtered.length, page, pageSize });
});

/** GET /admin/stats — marketplace health + monthly GMV (per currency). */
adminRoutes.get("/stats", async (c) => {
  const db = firestoreFromEnv(c.env);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const [activeProducts, pendingOrders, heldOrders, releasedOrders, refundRequestedOrders] =
    await Promise.all([
      db.queryCollection<Product>(collections.products, {
        filters: [{ field: "status", op: "==", value: "active" }],
      }),
      db.queryCollection<Order>(collections.orders, {
        filters: [{ field: "escrowStatus", op: "==", value: "pending_payment" }],
      }),
      db.queryCollection<Order>(collections.orders, {
        filters: [{ field: "escrowStatus", op: "==", value: "held" }],
      }),
      db.queryCollection<Order>(collections.orders, {
        filters: [
          { field: "escrowStatus", op: "==", value: "released" },
          { field: "createdAt", op: ">=", value: monthStart },
        ],
      }),
      db.queryCollection<Order>(collections.orders, {
        filters: [{ field: "escrowStatus", op: "==", value: "refund_requested" }],
      }),
    ]);

  const heldNeedAttention = heldOrders.filter((o) => needsAttentionFor(o)).length;
  const refundAttention = refundRequestedOrders.filter((o) => o.currency === "USD").length;

  const gmvThisMonth = { RWF: 0, USD: 0 };
  for (const order of [...releasedOrders, ...heldOrders]) {
    if (order.createdAt >= monthStart) {
      if (order.currency === "USD") gmvThisMonth.USD += order.totalPaid;
      else gmvThisMonth.RWF += order.totalPaid;
    }
  }

  return c.json({
    activeListings: activeProducts.length,
    ordersPendingPayment: pendingOrders.length,
    ordersHeld: heldOrders.length,
    refundAttention: refundAttention + heldNeedAttention,
    gmvThisMonth,
  });
});

const PRESIGN_TTL_SECONDS = 15 * 60;

async function presignDocumentUrl(
  env: Env,
  key: string,
): Promise<string | null> {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) {
    return null;
  }
  const presigned = await presignUrl(
    {
      accountId: R2_ACCOUNT_ID,
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    { method: "GET", bucket: R2_BUCKET_NAME, key, expiresInSeconds: PRESIGN_TTL_SECONDS },
  );
  return presigned.url;
}

/** GET /admin/verifications/pending — identity submissions awaiting review.
 * Pass `limit` (max 100) and `before` (a createdAt cursor) to page. */
adminRoutes.get("/verifications/pending", async (c) => {
  const db = firestoreFromEnv(c.env);

  const limitRaw = Number(c.req.query("limit") ?? "");
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.floor(limitRaw)) : undefined;
  const before = c.req.query("before") ?? undefined;

  const filters: QueryFilter[] = [{ field: "verificationStatus", op: "==", value: "pending" }];
  if (before) filters.push({ field: "createdAt", op: "<", value: before });

  const users = await db.queryCollection<User>(collections.users, {
    filters,
    orderBy: { field: "createdAt", direction: "ASCENDING" },
    limit,
  });

  const rows = await Promise.all(
    users.map(async (user) => ({
      uid: user.uid,
      name: user.name,
      email: user.email,
      phone: user.phone,
      photoUrl: user.photoUrl,
      phoneVerified: Boolean(user.phoneVerifiedAt),
      idDocumentType: (user.idDocumentType ?? null) as IdDocumentType | null,
      verificationSubmittedAt: user.verificationSubmittedAt ?? null,
      createdAt: user.createdAt,
      documentUrl: user.idDocumentKey
        ? await presignDocumentUrl(c.env, user.idDocumentKey)
        : null,
    })),
  );

  return c.json({
    verifications: rows,
    ...(limit && rows.length === limit
      ? { nextPageToken: rows[rows.length - 1]!.createdAt }
      : {}),
  });
});

/**
 * POST /admin/verifications/:uid/approve — marks a submission as verified and
 * notifies the user. Informational only: approval never gates selling.
 */
adminRoutes.post("/verifications/:uid/approve", async (c) => {
  const uid = c.req.param("uid");
  const db = firestoreFromEnv(c.env);
  const user = await db.getDoc<User>(`${collections.users}/${uid}`);
  if (!user) return httpError(c, 404, "User not found");
  if (user.verificationStatus !== "pending") {
    return httpError(c, 409, "Only pending submissions can be approved");
  }

  const now = new Date().toISOString();
  const updated = await db.updateDoc<User>(`${collections.users}/${uid}`, {
    verificationStatus: "verified",
    verificationReviewedAt: now,
    verificationNote: null,
    updatedAt: now,
  });

  await createNotification(
    c.env,
    uid,
    "verification_approved",
    "Identity verified",
    "Your identity document was approved. A verified badge now shows on your profile.",
  );

  return c.json({ user: updated });
});

/** POST /admin/verifications/:uid/reject — rejects a submission with a reason. */
adminRoutes.post("/verifications/:uid/reject", async (c) => {
  const uid = c.req.param("uid");
  const body = await parseBody(c);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason) return httpError(c, 400, "reason is required to reject a submission");

  const db = firestoreFromEnv(c.env);
  const user = await db.getDoc<User>(`${collections.users}/${uid}`);
  if (!user) return httpError(c, 404, "User not found");
  if (user.verificationStatus !== "pending") {
    return httpError(c, 409, "Only pending submissions can be rejected");
  }

  const now = new Date().toISOString();
  const updated = await db.updateDoc<User>(`${collections.users}/${uid}`, {
    verificationStatus: "rejected",
    verificationReviewedAt: now,
    verificationNote: reason,
    updatedAt: now,
  });

  await createNotification(
    c.env,
    uid,
    "verification_rejected",
    "Identity verification needs attention",
    `Your ID document was rejected: ${reason}. You can resubmit from your Verification page.`,
  );

  return c.json({ user: updated });
});
