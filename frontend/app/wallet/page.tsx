"use client";

import { useEffect, useMemo, useState } from "react";

import { formatPrice } from "@/lib/publicApi";
import { useSession } from "@/components/SessionContext";
import { fetchWallet, withdrawWallet } from "@/lib/wallet";
import { buildSellerReport } from "@/lib/reports";
import type { WalletResponse } from "@/types";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/Toast";

const PHONE_RE = /^\+?\d{9,15}$/;

const TYPE_META: Record<string, { label: string; cls: string }> = {
  credit: { label: "Sale", cls: "text-success" },
  debit: { label: "Withdrawal", cls: "text-secondary" },
  refund: { label: "Refund", cls: "text-warning" },
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function WalletPage() {
  const { toast } = useToast();
  const { user, firebaseUser } = useSession();
  const [data, setData] = useState<WalletResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const fallbackWallet = useMemo<WalletResponse>(() => {
    const report = buildSellerReport({
      period: "all",
      userUid: user?.uid ?? null,
      includeLocal: true,
    });
    return {
      walletBalance: report.releasedEarningsRwf,
      walletBalanceRwf: report.releasedEarningsRwf,
      walletBalanceUsd: 0,
      transactions: report.orders.slice(0, 6).map((o) => ({
        id: `${o.id}-${o.productId}`,
        userId: user?.uid ?? "local-studio",
        orderId: o.id,
        type: "credit" as const,
        amount: o.sellerNet,
        currency: o.currency,
        createdAt: o.createdAt,
      })),
    };
  }, [user?.uid]);

  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!firebaseUser) {
      Promise.resolve().then(() => {
        if (cancelled) return;
        setLoadError(null);
        setData(fallbackWallet);
      });
      return () => {
        cancelled = true;
      };
    }
    void fetchWallet()
      .then((wallet) => {
        if (cancelled) return;
        setLoadError(null);
        setData(wallet);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : "Could not load your wallet balance.");
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, fallbackWallet, retryTick]);

  const handleRetryWallet = () => {
    setLoadError(null);
    setData(null);
    setRetryTick((n) => n + 1);
  };

  const usdBalance = data?.walletBalanceUsd ?? 0;
  const rwfBalance =
    typeof data?.walletBalanceRwf === "number"
      ? data.walletBalanceRwf
      : Math.max(0, (data?.walletBalance ?? 0) - usdBalance);

  const handleWithdraw = async () => {
    const parsed = Number(amount);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError("Enter a whole RWF amount (no decimals).");
      return;
    }
    if (parsed > rwfBalance) {
      setError("Insufficient RWF wallet balance.");
      return;
    }
    if (!PHONE_RE.test(phone.trim())) {
      setError("Enter a valid MTN MoMo / Airtel number, e.g. 0788123456");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (firebaseUser) {
        const result = await withdrawWallet(parsed, phone.trim(), crypto.randomUUID());
        setData((prev) =>
          prev
            ? {
                ...prev,
                walletBalance: result.walletBalance,
                walletBalanceRwf:
                  typeof result.walletBalanceRwf === "number"
                    ? result.walletBalanceRwf
                    : Math.max(0, rwfBalance - parsed),
                transactions: [
                  {
                    id: result.transaction.id,
                    userId: user?.uid ?? "",
                    orderId: null,
                    type: "debit" as const,
                    amount: parsed,
                    currency: "RWF",
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.transactions,
                ],
              }
            : prev,
        );
      } else {
        setData((prev) =>
          prev
            ? {
                ...prev,
                walletBalance: Math.max(0, prev.walletBalance - parsed),
                walletBalanceRwf: Math.max(0, rwfBalance - parsed),
                transactions: [
                  {
                    id: crypto.randomUUID(),
                    userId: user?.uid ?? "local-studio",
                    orderId: null,
                    type: "debit" as const,
                    amount: parsed,
                    currency: "RWF",
                    createdAt: new Date().toISOString(),
                  },
                  ...prev.transactions,
                ],
              }
            : prev,
        );
      }
      setAmount("");
      setPhone("");
      toast({
        title: "Withdrawal initiated",
        description: `${formatPrice(parsed, "RWF")} is on its way to ${phone.trim()}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Withdrawal failed; your balance was restored");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="heading text-2xl text-foreground sm:text-3xl">Wallet &amp; Payouts</h1>
        <p className="mt-1 text-sm text-muted">
          Released escrow balance and Mobile Money withdrawals.
        </p>
      </div>

      {loadError ? (
        <div className="card space-y-3 border-danger/30 bg-danger-soft p-6 text-sm text-danger">
          <p className="font-medium">Couldn&apos;t load wallet</p>
          <p>{loadError}</p>
          <button type="button" onClick={handleRetryWallet} className="btn btn-secondary">
            Retry
          </button>
        </div>
      ) : data === null ? (
        <div className="grid gap-6 sm:grid-cols-[1.2fr_1fr]">
          <div className="skeleton h-64 w-full rounded-card" />
          <div className="skeleton h-64 w-full rounded-card" />
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-[1.2fr_1fr]">
          <div className="card p-6">
            <p className="text-sm text-muted">Available RWF balance</p>
            <p className="tabular-nums-price mt-2 text-4xl font-semibold tracking-tight text-foreground">
              {formatPrice(rwfBalance, "RWF")}
            </p>
            {usdBalance > 0 && (
              <div className="mt-3 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs text-secondary">
                <p className="font-medium text-foreground">
                  USD earnings: <span className="tabular-nums-price">{formatPrice(usdBalance, "USD")}</span>
                </p>
                <p className="mt-0.5 text-muted">
                  USD payouts aren&apos;t self-serve yet. Email{" "}
                  <span className="font-medium text-accent-strong">hello@handi.rw</span> and our team will
                  settle USD earnings directly.
                </p>
              </div>
            )}

            <div className="mt-6 rounded-xl border border-border bg-background p-4">
              <p className="text-sm font-medium text-foreground">Withdraw RWF to Mobile Money</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Amount (RWF)"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="field w-full"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="MoMo number"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="field w-full"
                />
              </div>
              <button
                type="button"
                onClick={handleWithdraw}
                disabled={busy || rwfBalance <= 0}
                className="btn btn-primary mt-4 w-full"
              >
                {busy
                  ? "Withdrawing..."
                  : rwfBalance <= 0
                    ? "No RWF balance available"
                    : "Withdraw to mobile money"}
              </button>
            </div>

            {error && <p className="mt-3 text-sm text-danger">{error}</p>}
          </div>

          <div className="card p-6">
            <p className="text-sm font-medium text-foreground">Activity</p>
            {data.transactions.length === 0 ? (
              <p className="mt-4 text-sm text-muted">No activity yet. Your sales will appear here.</p>
            ) : (
              <ul className="mt-4 flex flex-col divide-y divide-border">
                {data.transactions.map((tx) => {
                  const meta = TYPE_META[tx.type] ?? { label: tx.type, cls: "text-secondary" };
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <span className={cn("text-xs font-semibold uppercase tracking-wide", meta.cls)}>
                          {meta.label}
                        </span>
                        <p className="mt-0.5 text-xs text-muted">{formatDate(tx.createdAt)}</p>
                      </div>
                      <span
                        className={cn(
                          "tabular-nums-price text-sm font-semibold",
                          tx.type === "credit" ? "text-success" : "text-foreground",
                        )}
                      >
                        {tx.type === "debit" ? "-" : "+"}
                        {formatPrice(tx.amount, tx.currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
