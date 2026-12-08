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

const TYPE_BADGE: Record<string, { label: string; cls: string }> = {
  credit: { label: "Sale", cls: "badge-success" },
  debit: { label: "Withdrawal", cls: "badge-neutral" },
  refund: { label: "Refund", cls: "badge-warning" },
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
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const fallbackWallet = useMemo<WalletResponse>(() => {
    const report = buildSellerReport({ period: "all", userUid: user?.uid ?? null });
    return {
      walletBalance: report.releasedEarningsRwf,
      transactions: report.orders.slice(0, 6).map((o) => ({
        id: o.id,
        userId: user?.uid ?? "local-studio",
        orderId: o.id,
        type: "credit" as const,
        amount: o.sellerNet,
        currency: o.currency,
        createdAt: o.createdAt,
      })),
    };
  }, [user?.uid]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!firebaseUser) {
        setData(fallbackWallet);
        return;
      }
      setError(null);
      try {
        const wallet = await fetchWallet();
        if (!cancelled) setData(wallet);
      } catch {
        if (!cancelled) setData(fallbackWallet);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, fallbackWallet]);

  const primaryCurrency = data?.transactions[0]?.currency ?? "RWF";
  const hasMixedCurrencies =
    !!data && data.transactions.some((tx) => tx.currency !== data.transactions[0]!.currency);

  const handleWithdraw = async () => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter a valid amount");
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
        const result = await withdrawWallet(parsed, phone.trim());
        setData((prev) =>
          prev
            ? {
                walletBalance: result.walletBalance,
                transactions: [
                  {
                    id: crypto.randomUUID(),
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
                walletBalance: Math.max(0, prev.walletBalance - parsed),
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

      {data === null ? (
        <div className="grid gap-6 sm:grid-cols-[1.2fr_1fr]">
          <div className="skeleton h-64 w-full rounded-card" />
          <div className="skeleton h-64 w-full rounded-card" />
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-[1.2fr_1fr]">
          <div className="card p-6">
            <p className="text-sm text-muted">Available balance</p>
            <p className="mt-2 text-4xl font-semibold tracking-tight text-foreground">
              {formatPrice(data.walletBalance, primaryCurrency)}
            </p>
            {hasMixedCurrencies && (
              <p className="mt-2 text-xs text-muted">
                Balance includes a mix of RWF and USD earnings. Withdrawals currently support RWF.
              </p>
            )}

            <div className="mt-6 rounded-xl border border-border bg-background p-4">
              <p className="text-sm font-medium text-foreground">Withdraw</p>
              {primaryCurrency === "USD" && data.walletBalance > 0 ? (
                <p className="mt-2 text-xs leading-5 text-muted">
                  USD withdrawals aren&apos;t self-serve yet. Email{" "}
                  <span className="font-medium text-accent-strong">hello@handi.rw</span> and our team will
                  process it.
                </p>
              ) : (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min="1"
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
                    disabled={busy}
                    className="btn btn-primary mt-4 w-full"
                  >
                    {busy ? "Withdrawing..." : "Withdraw to mobile money"}
                  </button>
                </>
              )}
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
                  const meta = TYPE_BADGE[tx.type] ?? { label: tx.type, cls: "badge-neutral" };
                  return (
                    <li
                      key={tx.createdAt + tx.type + tx.amount}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <span className={cn("badge", meta.cls)}>{meta.label}</span>
                        <p className="mt-1 text-xs text-muted">{formatDate(tx.createdAt)}</p>
                      </div>
                      <span
                        className={cn(
                          "text-sm font-semibold",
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
