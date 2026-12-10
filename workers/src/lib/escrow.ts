// Escrow settlement logic shared by the release path and the scheduled refund.
//
// Money flow (see order creation in routes/orders.ts):
//   totalPaid = agreedAmount + deliveryFee  (always charged to the buyer)
// Delivery-fee settlement at release (kept explicit — easy to get wrong):
//   * deliveryFeePayer === "buyer"  -> buyer already paid the courier fee on top of
//     the price, so the artisan receives the FULL agreedAmount.
//   * deliveryFeePayer === "artisan" -> the artisan covers the courier out of escrow,
//     so the artisan receives agreedAmount - deliveryFee.
//   artisanCredit = agreedAmount - (deliveryFeePayer === "artisan" ? deliveryFee : 0)

import { firestoreFromEnv, type FirestoreClient } from "./firestore";
import { adjustMadeToOrderSlots, restoreReadyToShipStock } from "./inventory";
import { createNotification } from "./notify";
import { paypackFromEnv } from "./paypack";
import { pesapalFromEnv } from "./pesapal";
import { collections, type Currency, type Order, type Product, type WalletTransaction } from "../models";
import type { Env } from "../types";

/** Escrow hold window between payment confirmation and required delivery confirmation. */
export const DELIVERY_DEADLINE_MS = 5 * 24 * 60 * 60 * 1000;

/**
 * How long the buyer has to pay the remaining balance after the artisan marks
 * the piece ready (`awaiting_final_payment`). On expiry the order is cancelled
 * and the deposit stays with the artisan.
 */
export const FINAL_PAYMENT_TIMEOUT_MS = 3 * 24 * 60 * 60 * 1000;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function currencyWalletField(currency: string): "walletBalanceRwf" | "walletBalanceUsd" {
  return currency === "USD" ? "walletBalanceUsd" : "walletBalanceRwf";
}

export function walletCreditIncrements(
  uid: string,
  currency: Currency | string,
  amount: number,
): Array<{ path: string; field: string; delta: number }> {
  if (amount === 0) return [];
  const path = `${collections.users}/${uid}`;
  return [
    { path, field: "walletBalance", delta: amount },
    { path, field: currencyWalletField(currency), delta: amount },
  ];
}

/**
 * The money actually sitting in escrow for an order right now. Deposit plans
 * collect in two charges, so escrow only holds what has confirmed so far.
 * Orders created before the deposit/final split have no amounts and held their
 * full total up front.
 */
export function heldAmountFor(
  order: Pick<Order, "totalPaid" | "depositAmount" | "finalAmount" | "depositPaid" | "finalPaid">,
): number {
  if (!Number.isFinite(order.depositAmount) || !Number.isFinite(order.finalAmount)) {
    return order.totalPaid; // legacy order predates the deposit/final split
  }
  const held = (order.depositPaid ? order.depositAmount : 0) + (order.finalPaid ? order.finalAmount : 0);
  return held > 0 ? held : 0;
}

/**
 * The amount an artisan is entitled to out of escrow once delivery is confirmed.
 * Explicit, since the delivery-fee math is the easiest part of escrow to get wrong.
 */
export function artisanCreditFor(order: Pick<Order, "agreedAmount" | "deliveryFee" | "deliveryFeePayer">): number {
  return order.deliveryFeePayer === "artisan" ? order.agreedAmount - order.deliveryFee : order.agreedAmount;
}

async function restoreOrderInventoryOnce(
  env: Env,
  db: FirestoreClient,
  order: Order & { id: string },
  now: string,
): Promise<void> {
  if (order.inventoryRestored === true) return;
  if (order.productType === "ready_to_ship") {
    await restoreReadyToShipStock(env, order.productId, order.quantity ?? 1);
    return;
  }
  await adjustMadeToOrderSlots(env, order.productId, -1);
  const product = await db.getDoc<Product>(`${collections.products}/${order.productId}`);
  if (product && product.status === "sold" && product.artisanId === order.artisanId) {
    await db.updateDoc<Product>(`${collections.products}/${order.productId}`, {
      status: "active",
      reservedBy: null,
      reservedUntil: null,
      updatedAt: now,
    });
  }
}

/**
 * Releases escrow to the artisan's platform wallet. Called once when BOTH the
 * buyer and the artisan have confirmed delivery (or admin force-releases).
 */
export async function releaseToArtisan(
  env: Env,
  order: Order & { id: string },
): Promise<boolean> {
  const db = firestoreFromEnv(env);
  const now = new Date().toISOString();
  const credit = artisanCreditFor(order);

  const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
  if (!snap || snap.doc.escrowStatus !== "held") return false;

  const txId = crypto.randomUUID();
  const released = await db.commitWithCreate<WalletTransaction>(
    `${collections.orders}/${order.id}`,
    { escrowStatus: "released", updatedAt: now },
    snap.updateTime,
    collections.walletTransactions,
    {
      userId: order.artisanId,
      orderId: order.id,
      type: "credit",
      amount: credit,
      currency: order.currency,
      createdAt: now,
    },
    txId,
    walletCreditIncrements(order.artisanId, order.currency, credit),
  );
  if (!released) return false;

  if (order.productType !== "ready_to_ship") {
    await adjustMadeToOrderSlots(env, order.productId, -1);
  }

  await createNotification(
    env,
    order.artisanId,
    "escrow_released",
    "Funds released to your wallet",
    `${credit} ${order.currency} from order ${order.id} is now in your wallet.`,
    { orderId: order.id, productId: order.productId },
  );
  return true;
}

/**
 * Scheduled auto-refund (Cron Trigger): finds orders still "held" past their
 * delivery deadline without both confirmations, pushes the money back to the
 * buyer and reverts the product to active.
 */
export async function processExpiredOrders(
  env: Env,
): Promise<{ refunded: number; requested: number; skipped: number; forfeited: number }> {
  const db = firestoreFromEnv(env);
  const now = new Date().toISOString();

  // Reminder: orders whose delivery deadline is within the next 24h and which
  // are not yet confirmed by both parties. Deduplicated per order via CAS.
  const in24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const approaching = await db.queryCollection<Order>(collections.orders, {
    filters: [
      { field: "escrowStatus", op: "==", value: "held" },
      { field: "deliveryDeadline", op: ">", value: now },
      { field: "deliveryDeadline", op: "<", value: in24h },
    ],
  });
  for (const order of approaching) {
    if (order.buyerConfirmedDelivery && order.artisanConfirmedDelivery) continue;
    if (order.deadlineReminderSentAt) continue;

    const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
    if (!snap || snap.doc.escrowStatus !== "held" || snap.doc.deadlineReminderSentAt) continue;
    const claimed = await db.updateDocIf<Order>(
      `${collections.orders}/${order.id}`,
      { deadlineReminderSentAt: now, updatedAt: now },
      snap.updateTime,
    );
    if (!claimed) continue;

    await createNotification(
      env,
      order.artisanId,
      "delivery_deadline",
      "Delivery deadline approaching",
      `Your delivery window for order ${order.id} closes within 24h. Confirm delivery to release funds.`,
      { orderId: order.id, productId: order.productId },
    );
    await createNotification(
      env,
      order.buyerId,
      "delivery_deadline",
      "Confirm delivery to release funds",
      `Confirm delivery of your order before the deadline or the payment will be refunded.`,
      { orderId: order.id, productId: order.productId },
    );
  }

  const held = await db.queryCollection<Order>(collections.orders, {
    filters: [
      { field: "escrowStatus", op: "==", value: "held" },
      { field: "deliveryDeadline", op: ">", value: "" },
      { field: "deliveryDeadline", op: "<", value: now },
    ],
  });

  const result = { refunded: 0, requested: 0, skipped: 0, forfeited: 0 };

  // Group expired held Pesapal bag orders sharing a paymentReference so
  // Pesapal refundRequest is issued once for the batch instead of N times.
  const pesapalBatches = new Map<string, Array<Order & { id: string }>>();
  const singleOrders: Array<Order & { id: string }> = [];

  for (const order of held) {
    if (order.buyerConfirmedDelivery && order.artisanConfirmedDelivery) {
      result.skipped++;
      continue;
    }
    if (order.paymentProvider === "pesapal" && order.cartCheckoutId && order.paymentReference) {
      const group = pesapalBatches.get(order.paymentReference) ?? [];
      group.push(order);
      pesapalBatches.set(order.paymentReference, group);
    } else {
      singleOrders.push(order);
    }
  }

  for (const [paymentReference, batch] of pesapalBatches.entries()) {
    try {
      const eligible: Array<{
        order: Order & { id: string };
        updateTime: string;
        refundAmount: number;
      }> = [];
      for (const item of batch) {
        const snap = await db.getDocWithTime<Order>(`${collections.orders}/${item.id}`);
        if (!snap || snap.doc.escrowStatus !== "held") {
          result.skipped++;
          continue;
        }
        if (snap.doc.buyerConfirmedDelivery && snap.doc.artisanConfirmedDelivery) {
          result.skipped++;
          continue;
        }
        const refundAmount = heldAmountFor(snap.doc);
        if (refundAmount <= 0) {
          result.skipped++;
          continue;
        }
        eligible.push({ order: snap.doc, updateTime: snap.updateTime, refundAmount });
      }
      if (eligible.length === 0) continue;

      const batchRefundTotal = round2(eligible.reduce((sum, e) => sum + e.refundAmount, 0));
      await pesapalFromEnv(env).refundRequest({
        confirmationCode: paymentReference,
        amount: batchRefundTotal,
        username: eligible[0]!.order.buyerId,
        remarks: "Auto-refund: delivery window expired before confirmation",
      });

      for (const { order, updateTime, refundAmount } of eligible) {
        const updated = await db.updateDocIf<Order>(
          `${collections.orders}/${order.id}`,
          { escrowStatus: "refund_requested", inventoryRestored: true, updatedAt: now },
          updateTime,
        );
        if (!updated) {
          result.skipped++;
          continue;
        }
        result.requested++;
        await db.createDoc<WalletTransaction>(collections.walletTransactions, undefined, {
          userId: order.buyerId,
          orderId: order.id,
          type: "refund",
          amount: refundAmount,
          currency: order.currency,
          createdAt: now,
        });
        await createNotification(
          env,
          order.buyerId,
          "order_refunded",
          "Refund requested",
          `A refund of ${refundAmount} ${order.currency} for order ${order.id} was requested; the payment provider will finalize it.`,
          { orderId: order.id, productId: order.productId },
        );
        await restoreOrderInventoryOnce(env, db, order, now);
      }
    } catch (err) {
      console.error(`Batch auto-refund failed for reference ${paymentReference}:`, err);
      result.skipped += batch.length;
    }
  }

  for (const order of singleOrders) {
    try {
      const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
      if (!snap || snap.doc.escrowStatus !== "held") {
        result.skipped++;
        continue;
      }
      if (snap.doc.buyerConfirmedDelivery && snap.doc.artisanConfirmedDelivery) {
        result.skipped++;
        continue;
      }

      const currentOrder = snap.doc;
      const refundAmount = heldAmountFor(currentOrder);
      if (refundAmount <= 0) {
        result.skipped++;
        continue;
      }

      let nextStatus: Order["escrowStatus"];
      if (currentOrder.paymentProvider === "paypack") {
        if (!currentOrder.buyerPhoneNumber) {
          console.error(`Auto-refund: order ${currentOrder.id} has no buyerPhoneNumber; cannot cashout.`);
          result.skipped++;
          continue;
        }
        await paypackFromEnv(env).cashout(refundAmount, currentOrder.buyerPhoneNumber, currentOrder.id);
        nextStatus = "refunded";
      } else {
        await pesapalFromEnv(env).refundRequest({
          confirmationCode: currentOrder.paymentReference,
          amount: refundAmount,
          username: currentOrder.buyerId,
          remarks: "Auto-refund: delivery window expired before confirmation",
        });
        nextStatus = "refund_requested";
      }

      const updated = await db.updateDocIf<Order>(
        `${collections.orders}/${currentOrder.id}`,
        { escrowStatus: nextStatus, inventoryRestored: true, updatedAt: now },
        snap.updateTime,
      );
      if (!updated) {
        result.skipped++;
        continue;
      }
      if (nextStatus === "refunded") result.refunded++;
      else result.requested++;

      await db.createDoc<WalletTransaction>(collections.walletTransactions, undefined, {
        userId: currentOrder.buyerId,
        orderId: currentOrder.id,
        type: "refund",
        amount: refundAmount,
        currency: currentOrder.currency,
        createdAt: now,
      });

      await createNotification(
        env,
        currentOrder.buyerId,
        "order_refunded",
        nextStatus === "refunded" ? "Refunded — funds returned" : "Refund requested",
        nextStatus === "refunded"
          ? `Your payment of ${refundAmount} ${currentOrder.currency} for order ${currentOrder.id} was refunded.`
          : `A refund of ${refundAmount} ${currentOrder.currency} for order ${currentOrder.id} was requested; the payment provider will finalize it.`,
        { orderId: currentOrder.id, productId: currentOrder.productId },
      );

      await restoreOrderInventoryOnce(env, db, currentOrder, now);
    } catch (err) {
      console.error(`Auto-refund failed for order ${order.id}:`, err);
      result.skipped++;
    }
  }

  // Non-payment timeout (deposit plan): the buyer had FINAL_PAYMENT_TIMEOUT_MS
  // after the artisan marked the piece ready to pay the remaining balance.
  const cutoff = new Date(Date.now() - FINAL_PAYMENT_TIMEOUT_MS).toISOString();
  const awaitingFinalPayment = await db.queryCollection<Order>(collections.orders, {
    filters: [
      { field: "productionStatus", op: "==", value: "awaiting_final_payment" },
      { field: "productionStatusAt", op: "<", value: cutoff },
    ],
  });

  for (const order of awaitingFinalPayment) {
    if (order.escrowStatus !== "held" || order.productionStatus !== "awaiting_final_payment") continue;
    if (!(order.productionStatusAt < cutoff)) continue;

    try {
      const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
      if (
        !snap ||
        snap.doc.escrowStatus !== "held" ||
        snap.doc.productionStatus !== "awaiting_final_payment"
      ) {
        continue;
      }
      const deposit = heldAmountFor(snap.doc);

      const cancelled = {
        escrowStatus: "released" as const,
        productionStatus: "cancelled_forfeited" as const,
        productionStatusAt: now,
        inventoryRestored: true,
        updatedAt: now,
      };
      let committed: boolean;
      if (deposit > 0) {
        const created = await db.commitWithCreate<WalletTransaction>(
          `${collections.orders}/${order.id}`,
          cancelled,
          snap.updateTime,
          collections.walletTransactions,
          {
            userId: order.artisanId,
            orderId: order.id,
            type: "credit",
            amount: deposit,
            currency: order.currency,
            createdAt: now,
          },
          crypto.randomUUID(),
          walletCreditIncrements(order.artisanId, order.currency, deposit),
        );
        committed = created !== null;
      } else {
        const updated = await db.updateDocIf<Order>(`${collections.orders}/${order.id}`, cancelled, snap.updateTime);
        committed = updated !== null;
      }
      if (!committed) {
        result.skipped++;
        continue;
      }
      result.forfeited++;

      await restoreOrderInventoryOnce(env, db, snap.doc, now);

      await createNotification(
        env,
        order.buyerId,
        "order_cancelled_forfeited",
        "Order cancelled — final payment not received",
        `The remaining ${order.finalAmount} ${order.currency} for order ${order.id} wasn't paid within 3 days. The order is cancelled and the artisan keeps the ${deposit} ${order.currency} deposit.`,
        { orderId: order.id, productId: order.productId },
      );
      await createNotification(
        env,
        order.artisanId,
        "order_cancelled_forfeited",
        "Buyer missed the final payment deadline",
        `The buyer didn't pay the remaining ${order.finalAmount} ${order.currency} for order ${order.id} within 3 days. The order is cancelled and the ${deposit} ${order.currency} deposit was released to your wallet.`,
        { orderId: order.id, productId: order.productId },
      );
    } catch (err) {
      console.error(`Final-payment forfeiture failed for order ${order.id}:`, err);
      result.skipped++;
    }
  }

  // Clean up abandoned pending_payment checkouts older than 2 hours so RTS
  // stock and MTO capacity don't stay locked indefinitely.
  const pendingCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const stalePending = await db.queryCollection<Order>(collections.orders, {
    filters: [
      { field: "escrowStatus", op: "==", value: "pending_payment" },
      { field: "createdAt", op: "<", value: pendingCutoff },
    ],
  });
  for (const order of stalePending) {
    if (order.escrowStatus !== "pending_payment" || !(order.createdAt < pendingCutoff)) continue;
    try {
      const snap = await db.getDocWithTime<Order>(`${collections.orders}/${order.id}`);
      if (!snap || snap.doc.escrowStatus !== "pending_payment") continue;
      const marked = await db.updateDocIf<Order>(
        `${collections.orders}/${order.id}`,
        { escrowStatus: "failed", inventoryRestored: true, updatedAt: now },
        snap.updateTime,
      );
      if (!marked) continue;
      if (snap.doc.inventoryRestored === true) continue;
      if (order.productType === "ready_to_ship") {
        if (order.stockReserved === true) {
          await restoreReadyToShipStock(env, order.productId, order.quantity ?? 1);
        }
      } else {
        await adjustMadeToOrderSlots(env, order.productId, -1);
        const product = await db.getDoc<Product>(`${collections.products}/${order.productId}`);
        if (
          product &&
          product.artisanId === order.artisanId &&
          (product.status === "reserved" || product.status === "sold")
        ) {
          await db.updateDoc<Product>(`${collections.products}/${order.productId}`, {
            status: "active",
            reservedBy: null,
            reservedUntil: null,
            updatedAt: now,
          });
        }
      }
    } catch (err) {
      console.error(`Pending order cleanup failed for ${order.id}:`, err);
    }
  }

  return result;
}
