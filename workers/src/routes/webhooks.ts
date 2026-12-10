import { Hono } from "hono";

import { firestoreFromEnv, type FirestoreClient } from "../lib/firestore";
import { httpError } from "../lib/http";
import {
  adjustMadeToOrderSlots,
  decrementReadyToShipStock,
  restoreReadyToShipStock,
} from "../lib/inventory";
import { createNotification } from "../lib/notify";
import { paypackFromEnv } from "../lib/paypack";
import { pesapalFromEnv } from "../lib/pesapal";
import { collections, type Order, type Product } from "../models";
import type { AppEnv, Env } from "../types";
import { DELIVERY_DEADLINE_MS } from "../lib/escrow";

export const webhookRoutes = new Hono<AppEnv>();

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Constant-time string comparison to avoid leaking secret length/prefix via timing. */
function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Finds all orders a provider reference belongs to (single item or multi-item
 * cart batch). Deposit plans take two charges (up-front + remaining balance),
 * each with its own ref/tracking id, so both fields are searched.
 */
async function findOrdersByReference(
  db: FirestoreClient,
  reference: string,
): Promise<{ orders: Array<Order & { id: string }>; isFinal: boolean } | null> {
  const initial = await db.queryCollection<Order>(collections.orders, {
    filters: [{ field: "paymentReference", op: "==", value: reference }],
    limit: 25,
  });
  if (initial.length > 0) return { orders: initial, isFinal: false };
  const final = await db.queryCollection<Order>(collections.orders, {
    filters: [{ field: "finalPaymentReference", op: "==", value: reference }],
    limit: 5,
  });
  if (final.length > 0) return { orders: final, isFinal: true };
  return null;
}

function isOrderSettled(order: Order, isFinal: boolean): boolean {
  if (isFinal) {
    return order.finalPaid === true || order.productionStatus !== "awaiting_final_payment";
  }
  return (
    order.escrowStatus === "held" ||
    order.escrowStatus === "released" ||
    order.escrowStatus === "refunded" ||
    order.escrowStatus === "refund_requested"
  );
}

/** True while the up-front charge left a remaining balance to collect later. */
function needsFinalPayment(order: Order): boolean {
  return order.finalAmount > 0 && order.finalPaid !== true;
}

/** Notifies both parties that escrow now holds the buyer's money. */
async function notifyPaymentHeld(env: Env, order: Order & { id: string }): Promise<void> {
  const depositOnly = order.paymentPlan === "deposit" && needsFinalPayment(order);
  await createNotification(
    env,
    order.artisanId,
    "payment_held",
    "Payment received — start production",
    depositOnly
      ? "The buyer's deposit is held safely. Make the piece to order, then mark it ready for delivery to collect the remaining balance."
      : "The buyer's payment arrived and is held safely. Make the piece to order, then mark it ready for delivery.",
    { orderId: order.id, productId: order.productId },
  );
  await createNotification(
    env,
    order.buyerId,
    "payment_held",
    "Payment held safely",
    depositOnly
      ? "Your deposit is held in escrow. The remaining balance is due when the artisan marks the piece ready."
      : "Your payment is held in escrow until you confirm delivery.",
    { orderId: order.id, productId: order.productId },
  );
}

/** Notifies both parties that the remaining balance (deposit plan) landed. */
async function notifyFinalPaymentReceived(env: Env, order: Order & { id: string }): Promise<void> {
  await createNotification(
    env,
    order.artisanId,
    "final_payment_received",
    "Remaining payment received — deliver now",
    "The buyer paid the remaining balance; the full amount is held in escrow. Arrange delivery and confirm once done.",
    { orderId: order.id, productId: order.productId },
  );
  await createNotification(
    env,
    order.buyerId,
    "final_payment_received",
    "Remaining payment received",
    "Your remaining payment is held in escrow. Confirm delivery once your piece arrives to release the funds.",
    { orderId: order.id, productId: order.productId },
  );
}

/** Notifies both parties that a ready-to-ship purchase is paid and ships now. */
async function notifyReadyToShipHeld(env: Env, order: Order & { id: string }): Promise<void> {
  await createNotification(
    env,
    order.artisanId,
    "payment_held",
    "Payment received — ship the item",
    "The buyer's payment arrived and is held safely. Ship the item and confirm delivery once done.",
    { orderId: order.id, productId: order.productId },
  );
  await createNotification(
    env,
    order.buyerId,
    "payment_held",
    "Payment held safely",
    "Your payment is held in escrow until you confirm delivery.",
    { orderId: order.id, productId: order.productId },
  );
}

function expectedBatchAmount(orders: Array<Order & { id: string }>, isFinal: boolean): number {
  if (isFinal) {
    return round2(orders.reduce((sum, o) => sum + (Number.isFinite(o.finalAmount) ? o.finalAmount : 0), 0));
  }
  const explicitBatchTotal = orders[0]?.cartBatchTotal;
  if (typeof explicitBatchTotal === "number" && Number.isFinite(explicitBatchTotal) && explicitBatchTotal > 0) {
    return round2(explicitBatchTotal);
  }
  return round2(
    orders.reduce(
      (sum, o) => sum + (Number.isFinite(o.depositAmount) ? o.depositAmount : o.totalPaid),
      0,
    ),
  );
}

async function settleSuccessfulOrders(
  env: Env,
  db: FirestoreClient,
  orders: Array<Order & { id: string }>,
  isFinal: boolean,
  now: string,
): Promise<void> {
  for (const order of orders) {
    const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
    if (!snap || isOrderSettled(snap.doc, isFinal)) continue;
    const current = snap.doc;
    const isRts = current.productType === "ready_to_ship";

    if (isFinal) {
      const updated = await db.updateDocIf<Order>(
        `${collections.orders}/${current.id}`,
        {
          finalPaid: true,
          productionStatus: "awaiting_delivery",
          productionStatusAt: now,
          deliveryDeadline: new Date(Date.now() + DELIVERY_DEADLINE_MS).toISOString(),
          updatedAt: now,
        },
        snap.updateTime,
      );
      if (!updated) continue;
      await notifyFinalPaymentReceived(env, current);
      continue;
    }

    if (isRts) {
      const updated = await db.updateDocIf<Order>(
        `${collections.orders}/${current.id}`,
        {
          escrowStatus: "held",
          depositPaid: true,
          finalPaid: true,
          productionStatus: "awaiting_delivery",
          productionStatusAt: now,
          deliveryDeadline: new Date(Date.now() + DELIVERY_DEADLINE_MS).toISOString(),
          updatedAt: now,
        },
        snap.updateTime,
      );
      if (!updated) continue;
      await notifyReadyToShipHeld(env, current);
      if (current.stockReserved !== true) {
        await decrementReadyToShipStock(env, current.productId, current.quantity ?? 1);
      }
      continue;
    }

    const startsProduction = current.productionStatus === "pending_deposit";
    const updated = await db.updateDocIf<Order>(
      `${collections.orders}/${current.id}`,
      {
        escrowStatus: "held",
        depositPaid: true,
        finalPaid: !needsFinalPayment(current),
        productionStatus: startsProduction ? "in_production" : current.productionStatus,
        productionStatusAt: startsProduction ? now : current.productionStatusAt,
        updatedAt: now,
      },
      snap.updateTime,
    );
    if (!updated) continue;
    await notifyPaymentHeld(env, current);
    const product = await db.getDoc<Product>(`${collections.products}/${current.productId}`);
    if (product && product.artisanId === current.artisanId && product.status !== "removed") {
      await db.updateDoc<Product>(`${collections.products}/${current.productId}`, {
        status: "sold",
        reservedBy: null,
        reservedUntil: null,
        updatedAt: now,
      });
    }
  }
}

async function failOrdersAndRestoreInventory(
  env: Env,
  db: FirestoreClient,
  orders: Array<Order & { id: string }>,
  isFinal: boolean,
  now: string,
): Promise<void> {
  for (const order of orders) {
    const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
    if (!snap) continue;
    const current = snap.doc;

    if (isFinal) {
      if (current.finalPaid === true || current.productionStatus !== "awaiting_final_payment") continue;
      const updated = await db.updateDocIf<Order>(
        `${collections.orders}/${current.id}`,
        {
          finalPaymentReference: null,
          finalPaymentRedirectUrl: null,
          updatedAt: now,
        },
        snap.updateTime,
      );
      if (!updated) continue;
      await createNotification(
        env,
        current.buyerId,
        "final_payment_failed",
        "Remaining payment failed",
        `The payment of ${current.finalAmount} ${current.currency} for the remaining balance didn't go through. Please try again so the artisan can deliver.`,
        { orderId: current.id, productId: current.productId },
      );
      continue;
    }

    if (current.escrowStatus === "failed") continue;
    const wasAlreadyRestored = current.inventoryRestored === true;
    const updated = await db.updateDocIf<Order>(
      `${collections.orders}/${current.id}`,
      {
        escrowStatus: "failed",
        inventoryRestored: true,
        updatedAt: now,
      },
      snap.updateTime,
    );
    if (!updated || wasAlreadyRestored) continue;

    if (current.productType === "ready_to_ship") {
      if (current.stockReserved === true) {
        await restoreReadyToShipStock(env, current.productId, current.quantity ?? 1);
      }
    } else {
      await adjustMadeToOrderSlots(env, current.productId, -1);
      const product = await db.getDoc<Product>(`${collections.products}/${current.productId}`);
      if (product && product.artisanId === current.artisanId) {
        await db.updateDoc<Product>(`${collections.products}/${current.productId}`, {
          status: "active",
          reservedBy: null,
          reservedUntil: null,
          updatedAt: now,
        });
      }
    }
  }
}

/**
 * POST /webhooks/paypack — Paypack calls this when a cashin/cashout changes
 * status. Signature-verified with X-Paypack-Signature.
 */
webhookRoutes.post("/paypack", async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header("X-Paypack-Signature") ?? null;

  const valid = await paypackFromEnv(c.env).verifyWebhookSignature(rawBody, signature);
  if (!valid) {
    console.error("Paypack webhook: signature verification failed.");
    return httpError(c, 401, "Invalid signature");
  }

  let event: {
    ref?: unknown;
    status?: unknown;
    kind?: unknown;
    amount?: unknown;
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return httpError(c, 400, "Invalid webhook body");
  }

  const ref = typeof event.ref === "string" ? event.ref : null;
  const status = typeof event.status === "string" ? event.status : "";
  const kind = typeof event.kind === "string" ? event.kind : "";

  if (kind !== "CASHIN") {
    return c.json({ status: 200 });
  }
  if (!ref) return httpError(c, 400, "Missing ref");

  const db = firestoreFromEnv(c.env);
  const now = new Date().toISOString();
  const found = await findOrdersByReference(db, ref);
  if (!found) {
    console.error(`Paypack webhook: no order for ref ${ref}`);
    return c.json({ status: 200 });
  }
  const { orders, isFinal } = found;
  const pendingOrders = orders.filter((o) => !isOrderSettled(o, isFinal));
  if (pendingOrders.length === 0) {
    return c.json({ status: 200 });
  }

  if (status === "successful") {
    if (event.amount !== undefined && event.amount !== null) {
      const validRawAmount =
        typeof event.amount === "number" ||
        (typeof event.amount === "string" && event.amount.trim().length > 0);
      const reportedAmount = validRawAmount ? Number(event.amount) : NaN;
      const expected = expectedBatchAmount(orders, isFinal);
      if (!Number.isFinite(reportedAmount) || Math.abs(reportedAmount - expected) >= 1) {
        console.error(
          `Paypack webhook: amount mismatch for ${ref}: reported ${reportedAmount}, expected ${expected}.`,
        );
        await failOrdersAndRestoreInventory(c.env, db, pendingOrders, isFinal, now);
        return httpError(c, 400, "Amount mismatch");
      }
    }

    await settleSuccessfulOrders(c.env, db, pendingOrders, isFinal, now);
  } else if (status === "failed") {
    await failOrdersAndRestoreInventory(c.env, db, pendingOrders, isFinal, now);
  }

  return c.json({ status: 200 });
});

/**
 * GET/POST /webhooks/pesapal-ipn — Pesapal IPN (may arrive via GET or POST).
 * Looks up the transaction by order_tracking_id and reconciles all orders in
 * the checkout (single item or bag batch).
 */
webhookRoutes.all("/pesapal-ipn", async (c) => {
  const ipnSecret = c.env.PESAPAL_IPN_SECRET;
  if (ipnSecret) {
    const provided = c.req.query("secret") ?? "";
    if (!provided || !timingSafeEqualStr(provided, ipnSecret)) {
      console.error("Pesapal IPN: missing/invalid secret.");
      return c.json({ status: 401 }, 401);
    }
  }

  const query = c.req.query("orderTrackingId") ?? c.req.query("OrderTrackingId");
  let orderTrackingId = query ?? null;

  if (!orderTrackingId) {
    try {
      const body = await c.req.json().catch(() => null);
      orderTrackingId = (body as { orderTrackingId?: string } | null)?.orderTrackingId ?? null;
    } catch {
      orderTrackingId = null;
    }
  }

  const respond = (extra: Record<string, unknown> = {}) =>
    c.json({
      orderNotificationType: "GET",
      orderTrackingId: orderTrackingId ?? "",
      orderMerchantReference: "",
      status: 200,
      ...extra,
    });

  if (!orderTrackingId) {
    return c.json(
      {
        orderNotificationType: "GET",
        orderTrackingId: "",
        orderMerchantReference: "",
        status: 200,
      },
      400,
    );
  }

  let tx: Record<string, unknown>;
  try {
    tx = await pesapalFromEnv(c.env).getTransactionStatus(orderTrackingId);
  } catch (err) {
    console.error(`Pesapal IPN: status lookup failed for ${orderTrackingId}`, err);
    return c.json({
      orderNotificationType: "GET",
      orderTrackingId,
      orderMerchantReference: "",
      status: 500,
    }, 502);
  }

  const statusCode = Number(tx.status_code ?? -1);
  const merchantReference = typeof tx.merchant_reference === "string" ? tx.merchant_reference : "";
  const db = firestoreFromEnv(c.env);
  const now = new Date().toISOString();
  const found = await findOrdersByReference(db, orderTrackingId);

  if (found) {
    const { orders, isFinal } = found;
    const pendingOrders = orders.filter((o) => !isOrderSettled(o, isFinal));

    if (pendingOrders.length > 0) {
      if (statusCode === 1) {
        const expectedAmount = expectedBatchAmount(orders, isFinal);
        const reportedAmount = Number(tx.amount);
        const amountMatch =
          Number.isFinite(reportedAmount) &&
          Math.abs(reportedAmount - expectedAmount) < 0.01;
        if (!amountMatch) {
          console.error(
            `Pesapal IPN: amount mismatch for ${orderTrackingId}: reported ${reportedAmount}, expected ${expectedAmount}.`,
          );
          await failOrdersAndRestoreInventory(c.env, db, pendingOrders, isFinal, now);
          return respond({ orderMerchantReference: merchantReference });
        }

        await settleSuccessfulOrders(c.env, db, pendingOrders, isFinal, now);
      } else if (statusCode === 2 || statusCode === 3) {
        await failOrdersAndRestoreInventory(c.env, db, pendingOrders, isFinal, now);
      }
    }
  }

  return respond({ orderMerchantReference: merchantReference });
});
