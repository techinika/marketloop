import { Hono } from "hono";

import { firestoreFromEnv, type QueryFilter } from "../lib/firestore";
import { httpError } from "../lib/http";
import { paypackFromEnv } from "../lib/paypack";
import { authMiddleware } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import { collections, type User, type WalletTransaction } from "../models";
import type { AppEnv } from "../types";

export const walletRoutes = new Hono<AppEnv>();

const PHONE_RE = /^\+?\d{9,15}$/;
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{1,128}$/;

interface WithdrawIdempotencyRecord {
  status: "pending" | "completed";
  payload?: {
    transaction: WalletTransaction & { id: string };
    walletBalance: number;
    walletBalanceRwf: number;
  };
}

function resolveSplitBalances(profile: User | null | undefined): {
  walletBalance: number;
  walletBalanceRwf: number;
  walletBalanceUsd: number;
} {
  const walletBalance = profile?.walletBalance ?? 0;
  const walletBalanceUsd = profile?.walletBalanceUsd ?? 0;
  const walletBalanceRwf =
    typeof profile?.walletBalanceRwf === "number"
      ? profile.walletBalanceRwf
      : Math.max(0, walletBalance - walletBalanceUsd);
  return { walletBalance, walletBalanceRwf, walletBalanceUsd };
}

/** GET /wallet — the caller's balance + transaction history, newest first.
 * Pass `limit` (max 100) and `before` (a createdAt cursor) to page backwards. */
walletRoutes.get("/", authMiddleware, async (c) => {
  const user = c.get("user");
  const db = firestoreFromEnv(c.env);

  const limitRaw = Number(c.req.query("limit") ?? "");
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(100, Math.floor(limitRaw)) : undefined;
  const before = c.req.query("before") ?? undefined;

  const filters: QueryFilter[] = [{ field: "userId", op: "==", value: user.uid }];
  if (before) filters.push({ field: "createdAt", op: "<", value: before });

  const profile = await db.getDoc<User>(`${collections.users}/${user.uid}`);
  const transactions = await db.queryCollection<WalletTransaction>(collections.walletTransactions, {
    filters,
    orderBy: { field: "createdAt", direction: "DESCENDING" },
    limit,
  });

  const { walletBalance, walletBalanceRwf, walletBalanceUsd } = resolveSplitBalances(profile);

  return c.json({
    walletBalance,
    walletBalanceRwf,
    walletBalanceUsd,
    transactions,
    ...(limit && transactions.length === limit
      ? { nextPageToken: transactions[transactions.length - 1]!.createdAt }
      : {}),
  });
});

/**
 * POST /wallet/withdraw — RWF withdrawals via Paypack cashout to the caller's
 * MoMo number. USD withdrawals are not self-serve yet (manual/contact support).
 */
walletRoutes.post(
  "/withdraw",
  rateLimit({ bucket: "wallet-withdraw", limit: 10, windowSeconds: 300 }),
  authMiddleware,
  async (c) => {
    const user = c.get("user");

    let body: { amount?: unknown; phoneNumber?: unknown; idempotencyKey?: unknown };
    try {
      body = await c.req.json();
    } catch {
      return httpError(c, 400, "Invalid JSON body");
    }

    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      return httpError(c, 400, "amount must be a positive whole number of RWF");
    }
    const phoneNumber = typeof body.phoneNumber === "string" ? body.phoneNumber.trim() : "";
    if (!PHONE_RE.test(phoneNumber)) {
      return httpError(c, 400, "A valid phone number is required");
    }

    let idempotencyKey: string | null = null;
    if (body.idempotencyKey !== undefined && body.idempotencyKey !== null && body.idempotencyKey !== "") {
      if (typeof body.idempotencyKey !== "string" || !IDEMPOTENCY_RE.test(body.idempotencyKey.trim())) {
        return httpError(c, 400, "idempotencyKey must be 1-128 alphanumeric, '-', or '_' characters");
      }
      idempotencyKey = body.idempotencyKey.trim();
    }

    const kv = c.env.OTP_KV;
    const idemCacheKey = idempotencyKey ? `withdraw-idem:${user.uid}:${idempotencyKey}` : null;
    if (idemCacheKey && kv && typeof kv.get === "function") {
      const existing = await kv.get<WithdrawIdempotencyRecord>(idemCacheKey, "json").catch(() => null);
      if (existing?.status === "completed" && existing.payload) {
        return c.json(existing.payload);
      }
      if (existing?.status === "pending") {
        return httpError(c, 409, "A withdrawal with this idempotencyKey is already in progress");
      }
      if (typeof kv.put === "function") {
        await kv.put(idemCacheKey, JSON.stringify({ status: "pending" }), { expirationTtl: 900 }).catch(() => undefined);
      }
    }

    const clearPendingIdem = async () => {
      if (idemCacheKey && kv && typeof kv.delete === "function") {
        await kv.delete(idemCacheKey).catch(() => undefined);
      }
    };

    const db = firestoreFromEnv(c.env);
    const now = new Date().toISOString();

    let transaction: (WalletTransaction & { id: string }) | null = null;
    let casSucceeded = false;
    let debitedBalance = 0;
    let debitedRwfBalance = 0;
    for (let attempt = 0; attempt < 5 && !casSucceeded; attempt++) {
      const snapshot = await db.getDocWithTime<User>(`${collections.users}/${user.uid}`);
      if (!snapshot) {
        await clearPendingIdem();
        return httpError(c, 404, "User profile not found");
      }
      const { doc: profile, updateTime } = snapshot;
      const { walletBalance: balance, walletBalanceRwf: rwfBalance } = resolveSplitBalances(profile);
      if (amount > rwfBalance || amount > balance) {
        await clearPendingIdem();
        return httpError(
          c,
          400,
          amount <= balance && amount > rwfBalance
            ? "Insufficient RWF wallet balance (USD earnings require support payout)"
            : "Insufficient wallet balance",
        );
      }

      const txId = crypto.randomUUID();
      const debit = {
        userId: user.uid,
        orderId: null,
        type: "debit" as const,
        amount,
        currency: "RWF" as const,
        createdAt: now,
      };
      const committed = await db.commitWithCreate<WalletTransaction>(
        `${collections.users}/${user.uid}`,
        {
          walletBalance: balance - amount,
          walletBalanceRwf: rwfBalance - amount,
          updatedAt: now,
        },
        updateTime,
        collections.walletTransactions,
        debit,
        txId,
      );
      if (!committed) continue;
      transaction = committed;
      debitedBalance = balance - amount;
      debitedRwfBalance = rwfBalance - amount;
      casSucceeded = true;
    }
    if (!casSucceeded || !transaction) {
      await clearPendingIdem();
      return httpError(c, 409, "Withdrawal conflicted with another transaction; please retry");
    }

    try {
      await paypackFromEnv(c.env).cashout(amount, phoneNumber, `withdraw-${user.uid}-${transaction.id}`);
    } catch (err) {
      await db.incrementField(`${collections.users}/${user.uid}`, "walletBalance", amount);
      await db.incrementField(`${collections.users}/${user.uid}`, "walletBalanceRwf", amount);
      await db.updateDoc<WalletTransaction>(`${collections.walletTransactions}/${transaction.id}`, {
        type: "refund",
      });
      await clearPendingIdem();
      return c.json({
        error: err instanceof Error ? err.message : "Withdrawal failed; balance restored",
      }, 502);
    }

    const responsePayload = {
      transaction,
      walletBalance: debitedBalance,
      walletBalanceRwf: debitedRwfBalance,
    };
    if (idemCacheKey && kv && typeof kv.put === "function") {
      await kv
        .put(
          idemCacheKey,
          JSON.stringify({ status: "completed", payload: responsePayload } satisfies WithdrawIdempotencyRecord),
          { expirationTtl: 900 },
        )
        .catch(() => undefined);
    }

    return c.json(responsePayload);
  },
);
